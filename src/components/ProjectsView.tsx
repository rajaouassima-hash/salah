import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Edit3,
  FolderKanban,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { api, type GeneratedProjectPlan } from '../services/api';
import type { AppPage, Project, ProjectStatus, WorkspaceData } from '../types/adhd';
import { calculateProjectProgress, getLocalTodayIso } from '../utils/adhdLogic';

interface ProjectsViewProps {
  workspace: WorkspaceData;
  onRefresh: () => Promise<void>;
  onNavigate: (page: AppPage, options?: { projectId?: string }) => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  workspace,
  onRefresh,
  onNavigate,
}) => {
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [showAiWizard, setShowAiWizard] = useState(false);
  const [error, setError] = useState('');

  // Full 16-field Project Template state
  const [name, setName] = useState('');
  const [goalId, setGoalId] = useState('');
  const [description, setDescription] = useState('');
  const [objective, setObjective] = useState('');
  const [businessReason, setBusinessReason] = useState('');
  const [scope, setScope] = useState('');
  const [outOfScope, setOutOfScope] = useState('');
  const [expectedDeliverables, setExpectedDeliverables] = useState('');
  const [successMetrics, setSuccessMetrics] = useState('');
  const [ownerName, setOwnerName] = useState(workspace.user.name);
  const [contributors, setContributors] = useState('');
  const [requiredResources, setRequiredResources] = useState('');
  const [budget, setBudget] = useState(0);
  const [actualSpend, setActualSpend] = useState(0);
  const [startDate, setStartDate] = useState(getLocalTodayIso());
  const [deadline, setDeadline] = useState('');
  const [dependencies, setDependencies] = useState('');
  const [risks, setRisks] = useState('');
  const [completionCriteria, setCompletionCriteria] = useState('');
  const [makeMainActive, setMakeMainActive] = useState(false);
  const [saving, setSaving] = useState(false);

  // AI Plan a Project wizard state
  const [aiObjective, setAiObjective] = useState('');
  const [aiGoalId, setAiGoalId] = useState('');
  const [aiPlan, setAiPlan] = useState<GeneratedProjectPlan | null>(null);
  const [aiMakeMain, setAiMakeMain] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const openCreateModal = () => {
    setEditingProject(null);
    setName('');
    setGoalId('');
    setDescription('');
    setObjective('');
    setBusinessReason('');
    setScope('');
    setOutOfScope('');
    setExpectedDeliverables('');
    setSuccessMetrics('');
    setOwnerName(workspace.user.name);
    setContributors('');
    setRequiredResources('');
    setBudget(0);
    setActualSpend(0);
    setStartDate(getLocalTodayIso());
    setDeadline('');
    setDependencies('');
    setRisks('');
    setCompletionCriteria('');
    setMakeMainActive(false);
    setError('');
    setShowTemplateModal(true);
  };

  const openEditModal = (p: Project) => {
    setEditingProject(p);
    setName(p.name);
    setGoalId(p.goalId || '');
    setDescription(p.description);
    setObjective(p.objective);
    setBusinessReason(p.businessReason);
    setScope(p.scope);
    setOutOfScope(p.outOfScope);
    setExpectedDeliverables(p.expectedDeliverables);
    setSuccessMetrics(p.successMetrics);
    setOwnerName(p.ownerName);
    setContributors(p.contributors);
    setRequiredResources(p.requiredResources);
    setBudget(p.budget);
    setActualSpend(p.actualSpend);
    setStartDate(p.startDate || getLocalTodayIso());
    setDeadline(p.deadline);
    setDependencies(p.dependencies);
    setRisks(p.risks);
    setCompletionCriteria(p.completionCriteria);
    setMakeMainActive(p.isMainActive);
    setError('');
    setShowTemplateModal(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: name.trim(),
        goalId: goalId || null,
        description,
        objective,
        businessReason,
        scope,
        outOfScope,
        expectedDeliverables,
        successMetrics,
        ownerName: ownerName.trim() || workspace.user.name,
        contributors,
        requiredResources,
        budget: Number(budget) || 0,
        actualSpend: Number(actualSpend) || 0,
        startDate,
        deadline,
        dependencies,
        risks,
        completionCriteria,
        isMainActive: makeMainActive,
        status: makeMainActive
          ? ('Active' as ProjectStatus)
          : editingProject
            ? editingProject.status === 'Active'
              ? 'Backlog'
              : editingProject.status
            : ('Backlog' as ProjectStatus),
      };
      if (editingProject) {
        await api.updateProject(editingProject.id, payload);
        setShowTemplateModal(false);
        await onRefresh();
      } else {
        const res = await api.createProject(payload);
        setShowTemplateModal(false);
        await onRefresh();
        onNavigate('project-details', { projectId: res.id });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAiPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiObjective.trim()) return;
    setAiLoading(true);
    setAiError('');
    try {
      const linkedGoal = workspace.goals.find((g) => g.id === aiGoalId);
      const plan = await api.aiPlanProject(
        aiObjective.trim(),
        linkedGoal ? `${linkedGoal.name} (${linkedGoal.targetOutcome})` : ''
      );
      setAiPlan(plan);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI planning failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApproveAiPlan = async () => {
    if (!aiPlan) return;
    setSaving(true);
    setAiError('');
    try {
      const res = await api.aiApproveProjectPlan({
        goalId: aiGoalId || null,
        makeMainActive: aiMakeMain,
        plan: aiPlan,
      });
      setShowAiWizard(false);
      setAiPlan(null);
      setAiObjective('');
      await onRefresh();
      onNavigate('project-details', { projectId: res.projectId });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to save project plan.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetMainActive = async (projectId: string) => {
    setError('');
    try {
      await api.updateProject(projectId, { isMainActive: true, status: 'Active' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update main active project.');
    }
  };

  const handleStatusChange = async (projectId: string, status: ProjectStatus) => {
    setError('');
    try {
      await api.updateProject(projectId, {
        status,
        isMainActive: status === 'Active',
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change project status.');
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    setError('');
    try {
      await api.deleteProject(projectId);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete project.');
    }
  };

  const mainProject = workspace.projects.find((p) => p.isMainActive) ?? null;
  const otherProjects = workspace.projects.filter((p) => p.id !== mainProject?.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Stage 3 & 4 · Single-Project Focus Rule
          </p>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-0.5">
            Projects ({workspace.projects.length})
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Keep one project Active at a time. Other projects stay safely in Backlog until ready.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setAiPlan(null);
              setAiError('');
              setShowAiWizard(true);
            }}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>AI Plan a Project</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Project Template</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Main Active Project Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
            <Star className="w-3.5 h-3.5" />
            <span>Main Active Project (1 Allowed)</span>
          </span>
          {mainProject && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEditModal(mainProject)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Charter</span>
              </button>
              <select
                aria-label={`Status for ${mainProject.name}`}
                value={mainProject.status}
                onChange={(e) =>
                  handleStatusChange(mainProject.id, e.target.value as ProjectStatus)
                }
                className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              >
                {['Active', 'Paused', 'Backlog', 'Completed', 'Cancelled'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {mainProject ? (
          (() => {
            const prog = calculateProjectProgress(
              mainProject.id,
              workspace.tasks,
              workspace.milestones,
              workspace.deliverables
            );
            const linkedGoal = workspace.goals.find((g) => g.id === mainProject.goalId);
            return (
              <div className="space-y-4">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                      {mainProject.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {linkedGoal ? `Goal: ${linkedGoal.name}` : 'No linked goal'} · Owner:{' '}
                      {mainProject.ownerName} · Deadline:{' '}
                      {mainProject.deadline || 'Unscheduled'}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400 pt-1">
                      {mainProject.objective || mainProject.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('project-details', { projectId: mainProject.id })}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 flex items-center gap-1.5 shrink-0 self-start"
                  >
                    <span>Open Breakdown & Milestones</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Progress</span>
                    <p className="font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {prog.percent}%
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Milestones</span>
                    <p className="font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {prog.completedMilestones}/{prog.totalMilestones}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Deliverables</span>
                    <p className="font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {prog.verifiedDeliverables}/{prog.totalDeliverables} verified
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Tasks Done</span>
                    <p className="font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {prog.doneTasks}/{prog.totalTasks}
                    </p>
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No project is currently marked Main Active. Promote one project below or create a new project.
          </p>
        )}
      </section>

      {/* Backlog / Paused / Completed Projects */}
      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Backlog, Paused & Completed Projects ({otherProjects.length})
        </h2>
        {otherProjects.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No additional projects in backlog.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {otherProjects.map((proj) => {
              const prog = calculateProjectProgress(
                proj.id,
                workspace.tasks,
                workspace.milestones,
                workspace.deliverables
              );
              const linkedGoal = workspace.goals.find((g) => g.id === proj.goalId);
              return (
                <article
                  key={proj.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {proj.status} · {linkedGoal ? linkedGoal.name : 'No goal'} · Due{' '}
                          {proj.deadline || 'TBD'}
                        </p>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                          {proj.name}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(proj)}
                          aria-label={`Edit project ${proj.name}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(proj.id)}
                          aria-label={`Delete project ${proj.name}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {proj.objective || proj.description}
                    </p>
                    <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {prog.doneTasks}/{prog.totalTasks} tasks · {prog.percent}% complete
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSetMainActive(proj.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Set Main Active
                      </button>
                      <select
                        aria-label={`Status for ${proj.name}`}
                        value={proj.status}
                        onChange={(e) =>
                          handleStatusChange(proj.id, e.target.value as ProjectStatus)
                        }
                        className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        {['Backlog', 'Active', 'Paused', 'Completed', 'Cancelled'].map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('project-details', { projectId: proj.id })}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                    >
                      <FolderKanban className="w-3.5 h-3.5" />
                      <span>Open Details</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Full 16-Field Project Definition Template Modal */}
      {showTemplateModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-start justify-center p-4 sm:pt-8 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowTemplateModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-template-title"
            className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden my-4"
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2
                  id="project-template-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  {editingProject ? `Edit Project: ${editingProject.name}` : 'New Project Definition Template'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Define clear scope, deliverables, success metrics, and completion criteria before starting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                aria-label="Close project modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveProject} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">1. Project Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Launch Client Onboarding Portal"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Linked Goal</label>
                  <select
                    value={goalId}
                    onChange={(e) => setGoalId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    <option value="">No goal linked</option>
                    {workspace.goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">2. Description</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">3. Objective</label>
                  <input
                    type="text"
                    value={objective}
                    onChange={(e) => setObjective(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">4. Business / Personal Reason</label>
                  <input
                    type="text"
                    value={businessReason}
                    onChange={(e) => setBusinessReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">5. Scope (Included)</label>
                  <textarea
                    rows={2}
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">6. Out of Scope</label>
                  <textarea
                    rows={2}
                    value={outOfScope}
                    onChange={(e) => setOutOfScope(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">7. Expected Deliverables</label>
                  <input
                    type="text"
                    value={expectedDeliverables}
                    onChange={(e) => setExpectedDeliverables(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">8. Success Metrics</label>
                  <input
                    type="text"
                    value={successMetrics}
                    onChange={(e) => setSuccessMetrics(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">9. Owner & Contributors</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Owner"
                      className="w-1/2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    />
                    <input
                      type="text"
                      value={contributors}
                      onChange={(e) => setContributors(e.target.value)}
                      placeholder="Contributors"
                      className="w-1/2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">10. Required Resources</label>
                  <input
                    type="text"
                    value={requiredResources}
                    onChange={(e) => setRequiredResources(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">11. Budget / Actual Spend ($)</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={budget}
                      onChange={(e) => setBudget(Number(e.target.value))}
                      placeholder="Budget"
                      className="w-1/2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                    />
                    <input
                      type="number"
                      value={actualSpend}
                      onChange={(e) => setActualSpend(Number(e.target.value))}
                      placeholder="Spend"
                      className="w-1/2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">12. Start Date / 13. Deadline</label>
                  <div className="flex gap-2">
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-1/2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                    />
                    <input
                      type="date"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      className="w-1/2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">14. Dependencies</label>
                  <input
                    type="text"
                    value={dependencies}
                    onChange={(e) => setDependencies(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">15. Risks</label>
                  <input
                    type="text"
                    value={risks}
                    onChange={(e) => setRisks(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">16. Completion Criteria</label>
                  <input
                    type="text"
                    value={completionCriteria}
                    onChange={(e) => setCompletionCriteria(e.target.value)}
                    placeholder="What proves 100% completion?"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={makeMainActive}
                  onChange={(e) => setMakeMainActive(e.target.checked)}
                />
                <span>Make this my single Main Active Project (moves current Active project to Backlog)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTemplateModal(false)}
                  className="px-4 py-2 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500"
                >
                  {saving ? 'Saving...' : editingProject ? 'Save Project Changes' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Plan a Project Wizard Modal */}
      {showAiWizard && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-start justify-center p-4 sm:pt-10 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAiWizard(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-project-wizard-title"
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden my-4"
          >
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2
                  id="ai-project-wizard-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>AI Project Planner</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Turn a project objective into milestones, deliverables, and tasks. Edit before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAiWizard(false)}
                aria-label="Close AI planner"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {aiError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {aiError}
                </div>
              )}

              <form onSubmit={handleGenerateAiPlan} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Link to Goal (Optional)</label>
                  <select
                    value={aiGoalId}
                    onChange={(e) => setAiGoalId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    <option value="">No linked goal</option>
                    {workspace.goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Describe what you want this project to achieve *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={aiObjective}
                    onChange={(e) => setAiObjective(e.target.value)}
                    placeholder="e.g., Launch a self-serve onboarding checklist for new SaaS customers in 2 weeks..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={aiLoading}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60"
                >
                  {aiLoading ? 'Generating Structured Plan...' : 'Generate Proposed Plan'}
                </button>
              </form>

              {aiPlan && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-medium">Proposed Project Name</label>
                    <input
                      type="text"
                      value={aiPlan.name}
                      onChange={(e) => setAiPlan({ ...aiPlan, name: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-medium"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-xs font-medium">Completion Criteria</label>
                    <input
                      type="text"
                      value={aiPlan.completionCriteria}
                      onChange={(e) =>
                        setAiPlan({ ...aiPlan, completionCriteria: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    />
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Proposed Milestones & Tasks ({aiPlan.milestones.length} milestones)
                    </p>
                    {aiPlan.milestones.map((m, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5"
                      >
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          M{idx + 1}: {m.name} (Day +{m.deadlineOffsetDays})
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Deliverable: {m.deliverableSummary}
                        </p>
                        <ul className="pl-4 list-disc text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
                          {m.tasks.map((t, tIdx) => (
                            <li key={tIdx}>
                              {t.title} — <span className="italic">{t.nextPhysicalAction}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={aiMakeMain}
                      onChange={(e) => setAiMakeMain(e.target.checked)}
                    />
                    <span>Set as Main Active Project upon approval</span>
                  </label>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAiPlan(null)}
                      className="px-3.5 py-2 rounded-lg text-xs text-slate-600 dark:text-slate-300"
                    >
                      Discard Draft
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleApproveAiPlan}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{saving ? 'Saving...' : 'Approve & Save Project Plan'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
