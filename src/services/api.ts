import type {
  Commitment,
  Deliverable,
  FocusSessionStatus,
  FocusSessionType,
  Goal,
  Milestone,
  PhysicalAction,
  Project,
  ReviewType,
  Subtask,
  Task,
  UserProfile,
  WorkspaceData,
} from '../types/adhd';

async function req<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'FocusOS',
      ...(options?.headers ?? {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface GeneratedProjectPlan {
  name: string;
  description: string;
  objective: string;
  businessReason: string;
  scope: string;
  outOfScope: string;
  expectedDeliverables: string;
  successMetrics: string;
  completionCriteria: string;
  risks: string;
  milestones: Array<{
    name: string;
    description: string;
    deliverableSummary: string;
    deadlineOffsetDays: number;
    successMetric: string;
    tasks: Array<{
      title: string;
      outcome: string;
      estimatedMinutes: number;
      nextPhysicalAction: string;
      completionCriteria: string;
    }>;
  }>;
}

export interface GeneratedTaskBreakdown {
  clarifiedOutcome: string;
  subtasks: Array<{ title: string }>;
  physicalActions: Array<{
    title: string;
    completionCondition: string;
    estimatedMinutes: number;
  }>;
}

export interface ClarifiedInboxProposal {
  needsClarification: boolean;
  clarifyingQuestion: string;
  classification: 'Task' | 'Project' | 'Idea' | 'Commitment' | 'Note' | 'Follow-up';
  recommendedStatus: 'TO DO' | 'WAITING' | 'INBOX';
  title: string;
  outcome: string;
  whyItMatters: string;
  nextPhysicalAction: string;
  completionCriteria: string;
  estimatedMinutes: number;
  suggestedDeadline: string;
  suggestedResponsiblePerson: string;
  dependenciesNote: string;
}

export const api = {
  // Auth
  getSession: () => req<{ user: UserProfile | null }>('/api/auth/session'),
  login: (email: string, password: string) =>
    req<{ user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, name: string, password: string) =>
    req<{ user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, name, password }),
    }),
  demoLogin: () =>
    req<{ user: UserProfile }>('/api/auth/demo', {
      method: 'POST',
    }),
  logout: () =>
    req<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  // Workspace
  getWorkspace: () => req<WorkspaceData>('/api/workspace'),
  updateProfile: (payload: Partial<UserProfile>) =>
    req<{ user: UserProfile }>('/api/settings/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Goals
  createGoal: (payload: Partial<Goal>) =>
    req<{ id: string }>('/api/goals', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateGoal: (id: string, payload: Partial<Goal>) =>
    req<{ ok: boolean }>(`/api/goals/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteGoal: (id: string) =>
    req<{ ok: boolean }>(`/api/goals/${id}`, { method: 'DELETE' }),

  // Projects
  createProject: (payload: Partial<Project>) =>
    req<{ id: string }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProject: (id: string, payload: Partial<Project>) =>
    req<{ ok: boolean }>(`/api/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteProject: (id: string) =>
    req<{ ok: boolean }>(`/api/projects/${id}`, { method: 'DELETE' }),

  // Milestones & Deliverables
  createMilestone: (payload: Partial<Milestone>) =>
    req<{ id: string }>('/api/milestones', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMilestone: (id: string, payload: Partial<Milestone>) =>
    req<{ ok: boolean }>(`/api/milestones/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteMilestone: (id: string) =>
    req<{ ok: boolean }>(`/api/milestones/${id}`, { method: 'DELETE' }),

  createDeliverable: (payload: Partial<Deliverable>) =>
    req<{ id: string }>('/api/deliverables', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateDeliverable: (id: string, payload: Partial<Deliverable>) =>
    req<{ ok: boolean }>(`/api/deliverables/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteDeliverable: (id: string) =>
    req<{ ok: boolean }>(`/api/deliverables/${id}`, { method: 'DELETE' }),

  // Tasks
  createTask: (payload: Partial<Task>) =>
    req<{ id: string }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTask: (id: string, payload: Partial<Task> & { transitionReason?: string }) =>
    req<{ ok: boolean }>(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteTask: (id: string) =>
    req<{ ok: boolean }>(`/api/tasks/${id}`, { method: 'DELETE' }),

  // Subtasks & Physical Actions
  createSubtask: (payload: Partial<Subtask>) =>
    req<{ id: string }>('/api/subtasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSubtask: (id: string, payload: Partial<Subtask>) =>
    req<{ ok: boolean }>(`/api/subtasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteSubtask: (id: string) =>
    req<{ ok: boolean }>(`/api/subtasks/${id}`, { method: 'DELETE' }),

  createPhysicalAction: (payload: Partial<PhysicalAction>) =>
    req<{ id: string }>('/api/physical-actions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  batchPhysicalActions: (payload: {
    taskId: string;
    subtasks?: Array<{ title: string }>;
    actions: Array<{
      title: string;
      completionCondition: string;
      estimatedMinutes: number;
    }>;
  }) =>
    req<{ ok: boolean }>('/api/physical-actions/batch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePhysicalAction: (id: string, payload: Partial<PhysicalAction>) =>
    req<{ ok: boolean }>(`/api/physical-actions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  reorderPhysicalActions: (orderedIds: string[]) =>
    req<{ ok: boolean }>('/api/physical-actions/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds }),
    }),
  deletePhysicalAction: (id: string) =>
    req<{ ok: boolean }>(`/api/physical-actions/${id}`, { method: 'DELETE' }),

  // Dependencies
  createDependency: (taskId: string, dependsOnTaskId: string) =>
    req<{ id: string }>('/api/dependencies', {
      method: 'POST',
      body: JSON.stringify({ taskId, dependsOnTaskId }),
    }),
  deleteDependency: (id: string) =>
    req<{ ok: boolean }>(`/api/dependencies/${id}`, { method: 'DELETE' }),

  // Commitments
  createCommitment: (payload: Partial<Commitment>) =>
    req<{ id: string }>('/api/commitments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCommitment: (id: string, payload: Partial<Commitment>) =>
    req<{ ok: boolean }>(`/api/commitments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteCommitment: (id: string) =>
    req<{ ok: boolean }>(`/api/commitments/${id}`, { method: 'DELETE' }),

  // Focus Sessions & Reviews
  logFocusSession: (payload: {
    taskId: string | null;
    actionId: string | null;
    sessionType: FocusSessionType;
    plannedMinutes: number;
    actualMinutes: number;
    status: FocusSessionStatus;
    notes: string;
    startedAt: string;
  }) =>
    req<{ id: string }>('/api/focus-sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  saveReview: (payload: {
    reviewType: ReviewType;
    periodKey: string;
    metricsSnapshot: Record<string, unknown>;
    distractions: string;
    stopAction: string;
    startAction: string;
    continueAction: string;
    nextObjective: string;
    notes: string;
  }) =>
    req<{ id: string }>('/api/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // AI Assistant Tools
  aiPlanProject: (objective: string, goalContext: string) =>
    req<GeneratedProjectPlan>('/api/ai/plan-project', {
      method: 'POST',
      body: JSON.stringify({ objective, goalContext }),
    }),
  aiApproveProjectPlan: (payload: {
    goalId?: string | null;
    makeMainActive?: boolean;
    plan: GeneratedProjectPlan;
  }) =>
    req<{ projectId: string }>('/api/ai/approve-project-plan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  aiBreakTask: (payload: {
    taskId?: string;
    taskTitle: string;
    taskDescription?: string;
    projectContext?: string;
  }) =>
    req<GeneratedTaskBreakdown>('/api/ai/break-task', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  aiNextAction: (taskId?: string) =>
    req<{
      taskId: string;
      taskTitle: string;
      nextPhysicalAction: string;
      estimatedMinutes: number;
      whyThisFirst: string;
      blockerNote: string;
    }>('/api/ai/next-action', {
      method: 'POST',
      body: JSON.stringify({ taskId }),
    }),
  aiClarifyInbox: (taskId: string, userAnswer?: string) =>
    req<ClarifiedInboxProposal>('/api/ai/clarify-inbox', {
      method: 'POST',
      body: JSON.stringify({ taskId, userAnswer }),
    }),
  aiPlanDay: () =>
    req<{
      summary: string;
      overloadWarning: string;
      recommendations: Array<{
        taskId: string;
        taskTitle: string;
        suggestedRank: 1 | 2 | 3;
        reason: string;
      }>;
    }>('/api/ai/plan-day', { method: 'POST' }),
  aiWeeklyReview: () =>
    req<{
      factualSummary: string;
      blockersAndRisks: string[];
      recommendedImprovements: string[];
      suggestedNextWeekObjective: string;
    }>('/api/ai/weekly-review', { method: 'POST' }),
};
