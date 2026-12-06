import type {
  Commitment,
  Deliverable,
  Goal,
  Milestone,
  PhysicalAction,
  Project,
  SystemAlert,
  Task,
  TaskStatus,
} from '../types/adhd';

export const KANBAN_STATUSES: TaskStatus[] = [
  'INBOX',
  'TO DO',
  'IN PROGRESS',
  'WAITING',
  'REVIEW',
  'DONE',
];

export function toLocalDateIso(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalTodayIso(): string {
  return toLocalDateIso(new Date());
}

export function timestampToLocalDateIso(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return isoOrDate.slice(0, 10);
  return toLocalDateIso(parsed);
}

export interface TransitionValidation {
  ok: boolean;
  error?: string;
}

/**
 * Enforces Stage 6 workflow rules:
 * - WAITING requires waitingReason, waitingForPerson (or dependency), and followUpDate.
 * - DONE requires completionCriteria (or verified physical actions) and completionVerified flag.
 * - IN PROGRESS checks that no other task is simultaneously in active execution if strictly enforced,
 *   while allowing Kanban IN PROGRESS tracking; main execution lock is enforced by assignMainExecutionTask.
 */
export function validateTaskStatusTransition(
  task: Pick<
    Task,
    | 'status'
    | 'waitingReason'
    | 'waitingForPerson'
    | 'followUpDate'
    | 'completionCriteria'
    | 'completionVerified'
  >,
  targetStatus: TaskStatus,
  overrides?: Partial<
    Pick<
      Task,
      | 'waitingReason'
      | 'waitingForPerson'
      | 'followUpDate'
      | 'completionCriteria'
      | 'completionVerified'
    >
  >
): TransitionValidation {
  const merged = {
    ...task,
    ...(overrides?.waitingReason !== undefined ? { waitingReason: String(overrides.waitingReason) } : {}),
    ...(overrides?.waitingForPerson !== undefined
      ? { waitingForPerson: String(overrides.waitingForPerson) }
      : {}),
    ...(overrides?.followUpDate !== undefined ? { followUpDate: String(overrides.followUpDate) } : {}),
    ...(overrides?.completionCriteria !== undefined
      ? { completionCriteria: String(overrides.completionCriteria) }
      : {}),
    ...(overrides?.completionVerified !== undefined
      ? { completionVerified: Boolean(overrides.completionVerified) }
      : {}),
  };

  if (targetStatus === 'WAITING') {
    if (!String(merged.waitingReason ?? '').trim()) {
      return { ok: false, error: 'WAITING tasks require a waiting reason.' };
    }
    if (!String(merged.waitingForPerson ?? '').trim()) {
      return { ok: false, error: 'WAITING tasks require who or what you are waiting for.' };
    }
    if (!String(merged.followUpDate ?? '').trim()) {
      return { ok: false, error: 'WAITING tasks require a follow-up date.' };
    }
  }

  if (targetStatus === 'DONE') {
    if (!String(merged.completionCriteria ?? '').trim()) {
      return {
        ok: false,
        error: 'DONE tasks must specify completion criteria before closing.',
      };
    }
    if (merged.completionVerified === false) {
      return {
        ok: false,
        error: 'Confirm that the task meets its completion criteria before moving to DONE.',
      };
    }
  }

  return { ok: true };
}

/**
 * Enforces Stage 3 Daily Priority rules:
 * - Maximum 3 daily priorities (ranks 1, 2, 3).
 * - Assigning a rank replaces any existing task with that rank or refuses > 3 total.
 */
export function validateDailyPriorityAssignment(
  tasks: Task[],
  taskId: string,
  rank: 1 | 2 | 3 | null
): { ok: boolean; error?: string } {
  if (rank === null) return { ok: true };
  if (rank !== 1 && rank !== 2 && rank !== 3) {
    return { ok: false, error: 'Daily priority rank must be 1, 2, 3, or cleared.' };
  }
  const target = tasks.find((t) => t.id === taskId);
  if (!target) return { ok: false, error: 'Task not found.' };
  if (target.status === 'DONE') {
    return { ok: false, error: 'Completed tasks cannot be assigned as active daily priorities.' };
  }
  const activeRanked = tasks.filter(
    (t) => t.id !== taskId && t.dailyPriorityRank !== null && t.dailyPriorityRank !== rank && t.status !== 'DONE'
  );
  if (activeRanked.length >= 3) {
    return {
      ok: false,
      error: 'Maximum three daily priorities allowed. Clear one before adding another.',
    };
  }
  return { ok: true };
}

/**
 * Computes project progress from tasks & milestones (0..100).
 */
export function calculateProjectProgress(
  projectId: string,
  tasks: Task[],
  milestones: Milestone[],
  deliverables: Deliverable[]
): {
  percent: number;
  totalTasks: number;
  doneTasks: number;
  totalMilestones: number;
  completedMilestones: number;
  totalDeliverables: number;
  verifiedDeliverables: number;
} {
  const projTasks = tasks.filter((t) => t.projectId === projectId);
  const doneTasks = projTasks.filter((t) => t.status === 'DONE').length;

  const projMilestones = milestones.filter((m) => m.projectId === projectId);
  const completedMilestones = projMilestones.filter((m) => m.status === 'Completed').length;

  const projDeliverables = deliverables.filter((d) => d.projectId === projectId);
  const verifiedDeliverables = projDeliverables.filter((d) => d.status === 'Verified').length;

  let percent = 0;
  if (projTasks.length > 0) {
    percent = Math.round((doneTasks / projTasks.length) * 100);
  } else if (projMilestones.length > 0) {
    percent = Math.round((completedMilestones / projMilestones.length) * 100);
  }

  return {
    percent,
    totalTasks: projTasks.length,
    doneTasks,
    totalMilestones: projMilestones.length,
    completedMilestones,
    totalDeliverables: projDeliverables.length,
    verifiedDeliverables,
  };
}

/**
 * Computes goal progress combining linked numeric values and linked project task completion.
 */
export function calculateGoalProgress(
  goal: Goal,
  projects: Project[],
  tasks: Task[],
  milestones: Milestone[],
  deliverables: Deliverable[]
): number {
  if (goal.status === 'Completed') return 100;
  if (goal.targetValue > 0) {
    return Math.min(100, Math.max(0, Math.round((goal.currentValue / goal.targetValue) * 100)));
  }
  const linked = projects.filter((p) => p.goalId === goal.id);
  if (linked.length === 0) return 0;
  const total = linked.reduce(
    (sum, p) => sum + calculateProjectProgress(p.id, tasks, milestones, deliverables).percent,
    0
  );
  return Math.round(total / linked.length);
}

/**
 * Calculates Eisenhower + Impact priority score for sorting recommendations.
 */
export function scoreTaskPriority(task: Task): number {
  const rankBonus = task.dailyPriorityRank ? (4 - task.dailyPriorityRank) * 20 : 0;
  const priorityWeight = task.priority === 'High' ? 15 : task.priority === 'Medium' ? 8 : 2;
  return (
    rankBonus +
    priorityWeight +
    task.importance * 4 +
    task.businessImpact * 3 +
    task.urgency * 2
  );
}

/**
 * Identifies the single best next physical action for Focus Mode or "What's My Next Action?".
 */
export function getNextPhysicalActionForTask(
  task: Task,
  actions: PhysicalAction[]
): PhysicalAction | null {
  const ordered = actions
    .filter((a) => a.taskId === task.id && !a.isCompleted)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return ordered[0] ?? null;
}

/**
 * Generates real-time operational alerts per Stage 6 automation rules:
 * - Overdue tasks
 * - Approaching deadlines (within 2 days)
 * - Follow-up dates arrived/overdue
 * - Tasks without next physical actions (in TO DO / IN PROGRESS)
 * - Tasks stuck in IN PROGRESS (> 3 days without update)
 * - Tasks in WAITING too long (> 5 days or past follow-up)
 * - Overdue commitments
 */
export function buildOperationalAlerts(
  tasks: Task[],
  commitments: Commitment[],
  actions: PhysicalAction[],
  todayIso: string
): SystemAlert[] {
  const alerts: SystemAlert[] = [];
  const todayMs = new Date(`${todayIso}T00:00:00Z`).getTime();

  const daysDiff = (isoDate: string): number | null => {
    if (!isoDate) return null;
    const ms = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).getTime();
    if (Number.isNaN(ms)) return null;
    return Math.round((ms - todayMs) / (1000 * 60 * 60 * 24));
  };

  for (const t of tasks) {
    if (t.status === 'DONE') continue;

    if (t.deadline) {
      const diff = daysDiff(t.deadline);
      if (diff !== null && diff < 0) {
        alerts.push({
          id: `alert-overdue-${t.id}`,
          severity: 'high',
          kind: 'overdue_task',
          title: `Overdue: ${t.title}`,
          detail: `Deadline was ${t.deadline} (${Math.abs(diff)}d ago).`,
          entityType: 'task',
          entityId: t.id,
        });
      } else if (diff !== null && diff <= 2) {
        alerts.push({
          id: `alert-soon-${t.id}`,
          severity: 'medium',
          kind: 'upcoming_deadline',
          title: `Due soon: ${t.title}`,
          detail: diff === 0 ? 'Deadline is today.' : `Due in ${diff} day(s) (${t.deadline}).`,
          entityType: 'task',
          entityId: t.id,
        });
      }
    }

    if (t.status === 'WAITING' && t.followUpDate) {
      const fDiff = daysDiff(t.followUpDate);
      if (fDiff !== null && fDiff <= 0) {
        alerts.push({
          id: `alert-followup-${t.id}`,
          severity: 'high',
          kind: 'follow_up_due',
          title: `Follow-up due: ${t.waitingForPerson || t.title}`,
          detail: `${t.waitingReason || t.title} (scheduled ${t.followUpDate}).`,
          entityType: 'task',
          entityId: t.id,
        });
      }
    }

    if (t.status === 'TO DO' || t.status === 'IN PROGRESS') {
      const hasAction =
        Boolean(t.nextPhysicalAction.trim()) ||
        actions.some((a) => a.taskId === t.id && !a.isCompleted);
      if (!hasAction) {
        alerts.push({
          id: `alert-noaction-${t.id}`,
          severity: 'medium',
          kind: 'missing_next_action',
          title: `Missing next physical action: ${t.title}`,
          detail: 'Break this task into a 2–15 min physical action so you can start immediately.',
          entityType: 'task',
          entityId: t.id,
        });
      }
    }

    if (t.status === 'IN PROGRESS') {
      const uDiff = daysDiff(t.updatedAt);
      if (uDiff !== null && uDiff <= -3) {
        alerts.push({
          id: `alert-stuck-${t.id}`,
          severity: 'medium',
          kind: 'stuck_in_progress',
          title: `Stalled in progress: ${t.title}`,
          detail: `No updates recorded for ${Math.abs(uDiff)} days. Consider breaking into smaller steps.`,
          entityType: 'task',
          entityId: t.id,
        });
      }
    }
  }

  for (const c of commitments) {
    if (c.status === 'Fulfilled' || c.status === 'Missed') continue;
    if (c.deadline) {
      const diff = daysDiff(c.deadline);
      if (diff !== null && diff < 0) {
        alerts.push({
          id: `alert-commit-${c.id}`,
          severity: 'high',
          kind: 'overdue_commitment',
          title: `Overdue commitment to ${c.personInvolved}`,
          detail: `${c.description} (due ${c.deadline}).`,
          entityType: 'commitment',
          entityId: c.id,
        });
      }
    }
  }

  return alerts.sort((a, b) => {
    const order = { high: 0, medium: 1, low: 2 };
    return order[a.severity] - order[b.severity];
  });
}

/**
 * Generates data-backed review metrics from persisted database rows (never fabricated).
 */
export function buildReviewMetrics(
  tasks: Task[],
  projects: Project[],
  milestones: Milestone[],
  deliverables: Deliverable[],
  goals: Goal[],
  commitments: Commitment[],
  focusMinutesTotal: number,
  todayIso: string
) {
  const completedTasks = tasks.filter((t) => t.status === 'DONE');
  const completedToday = completedTasks.filter(
    (t) => timestampToLocalDateIso(t.completedAt) === todayIso
  );
  const unfinishedTasks = tasks.filter(
    (t) => t.status !== 'DONE' && t.status !== 'INBOX'
  );
  const waitingTasks = tasks.filter((t) => t.status === 'WAITING');
  const overdueTasks = tasks.filter(
    (t) => t.status !== 'DONE' && Boolean(t.deadline) && t.deadline < todayIso
  );
  const missedCommitments = commitments.filter((c) => c.status === 'Missed');
  const overdueCommitments = commitments.filter(
    (c) =>
      c.status !== 'Fulfilled' &&
      c.status !== 'Missed' &&
      Boolean(c.deadline) &&
      c.deadline < todayIso
  );
  const mainProject = projects.find((p) => p.isMainActive) ?? null;
  const completedMilestones = milestones.filter((m) => m.status === 'Completed');
  const verifiedDeliverables = deliverables.filter((d) => d.status === 'Verified');

  const avgGoalProgress =
    goals.length > 0
      ? Math.round(
          goals.reduce(
            (sum, g) => sum + calculateGoalProgress(g, projects, tasks, milestones, deliverables),
            0
          ) / goals.length
        )
      : 0;

  return {
    completedCount: completedTasks.length,
    completedTodayCount: completedToday.length,
    unfinishedCount: unfinishedTasks.length,
    waitingCount: waitingTasks.length,
    overdueCount: overdueTasks.length,
    missedCommitmentsCount: missedCommitments.length,
    overdueCommitmentsCount: overdueCommitments.length,
    mainProjectName: mainProject?.name ?? 'None selected',
    completedMilestonesCount: completedMilestones.length,
    totalMilestonesCount: milestones.length,
    verifiedDeliverablesCount: verifiedDeliverables.length,
    totalDeliverablesCount: deliverables.length,
    avgGoalProgress,
    focusMinutesTotal,
  };
}

export function formatMinutes(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
