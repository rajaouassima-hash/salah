export type GoalCategory =
  | 'Business'
  | 'Career'
  | 'Financial'
  | 'Personal'
  | 'Learning'
  | 'Health & Lifestyle';

export type GoalStatus = 'Active' | 'Paused' | 'Completed' | 'Archived';

export type ProjectStatus = 'Backlog' | 'Active' | 'Paused' | 'Completed' | 'Cancelled';

export type MilestoneStatus = 'Planned' | 'In Progress' | 'Completed' | 'Blocked';

export type DeliverableStatus = 'Pending' | 'In Progress' | 'Verified';

export type TaskStatus =
  | 'INBOX'
  | 'TO DO'
  | 'IN PROGRESS'
  | 'WAITING'
  | 'REVIEW'
  | 'DONE';

export type PriorityLevel = 'High' | 'Medium' | 'Low';

export type InboxItemKind =
  | 'Idea'
  | 'Task'
  | 'Project'
  | 'Request'
  | 'Commitment'
  | 'Reminder'
  | 'Problem'
  | 'Follow-up'
  | 'Note';

export type CommitmentStatus =
  | 'Open'
  | 'In Progress'
  | 'Waiting'
  | 'Fulfilled'
  | 'Missed';

export type FocusSessionType = 'work' | 'short_break' | 'long_break';
export type FocusSessionStatus = 'completed' | 'paused' | 'blocked' | 'stopped';
export type ReviewType = 'daily' | 'weekly' | 'monthly';

export type AppPage =
  | 'dashboard'
  | 'inbox'
  | 'goals'
  | 'projects'
  | 'project-details'
  | 'my-tasks'
  | 'kanban'
  | 'focus'
  | 'calendar'
  | 'waiting'
  | 'commitments'
  | 'reviews'
  | 'reports'
  | 'ai-assistant'
  | 'settings';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: string;
  theme: 'light' | 'dark';
  defaultFocusMinutes: number;
  createdAt: string;
}

export interface Goal {
  id: string;
  userId: string;
  name: string;
  description: string;
  category: GoalCategory;
  strategicImportance: number; // 1-5
  targetOutcome: string;
  measurementMethod: string;
  targetValue: number;
  currentValue: number;
  startDate: string;
  targetDate: string;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  userId: string;
  goalId: string | null;
  name: string;
  description: string;
  objective: string;
  businessReason: string;
  scope: string;
  outOfScope: string;
  expectedDeliverables: string;
  successMetrics: string;
  startDate: string;
  deadline: string;
  ownerName: string;
  contributors: string;
  requiredResources: string;
  budget: number;
  actualSpend: number;
  dependencies: string;
  risks: string;
  completionCriteria: string;
  status: ProjectStatus;
  isMainActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  memberName: string;
  role: string;
  createdAt: string;
}

export interface Milestone {
  id: string;
  userId: string;
  projectId: string;
  name: string;
  description: string;
  deliverableSummary: string;
  responsiblePerson: string;
  deadline: string;
  successMetric: string;
  status: MilestoneStatus;
  sortOrder: number;
  createdAt: string;
}

export interface Deliverable {
  id: string;
  userId: string;
  projectId: string;
  milestoneId: string | null;
  title: string;
  description: string;
  completionCriteria: string;
  status: DeliverableStatus;
  dueDate: string;
  completedAt: string | null;
  createdAt: string;
}

export interface Task {
  id: string;
  userId: string;
  goalId: string | null;
  projectId: string | null;
  milestoneId: string | null;
  parentTaskId: string | null;
  title: string;
  description: string;
  outcome: string;
  kind: InboxItemKind;
  status: TaskStatus;
  priority: PriorityLevel;
  importance: number; // 1-5
  urgency: number; // 1-5
  businessImpact: number; // 1-5
  dailyPriorityRank: 1 | 2 | 3 | null;
  isMainExecution: boolean;
  responsiblePerson: string;
  category: string;
  source: string;
  createdDate: string;
  startDate: string;
  deadline: string;
  estimatedMinutes: number;
  actualMinutes: number;
  nextPhysicalAction: string;
  completionCriteria: string;
  completionVerified: boolean;
  waitingReason: string;
  waitingForPerson: string;
  followUpDate: string;
  externalCommitment: string;
  notes: string;
  attachments: string[];
  completedAt: string | null;
  updatedAt: string;
}

export interface Subtask {
  id: string;
  userId: string;
  taskId: string;
  title: string;
  isCompleted: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface PhysicalAction {
  id: string;
  userId: string;
  taskId: string;
  subtaskId: string | null;
  title: string;
  completionCondition: string;
  estimatedMinutes: number;
  isCompleted: boolean;
  completedAt: string | null;
  sortOrder: number;
  isAiGenerated: boolean;
  createdAt: string;
}

export interface TaskDependency {
  id: string;
  userId: string;
  taskId: string;
  dependsOnTaskId: string;
  createdAt: string;
}

export interface Commitment {
  id: string;
  userId: string;
  projectId: string | null;
  taskId: string | null;
  description: string;
  personInvolved: string;
  ownerName: string;
  accountabilityPartner: string;
  commitmentType: 'Promise' | 'Client' | 'Meeting' | 'Deliverable' | 'Delegated';
  deadline: string;
  followUpDate: string;
  status: CommitmentStatus;
  nextAction: string;
  proofOfCompletion: string;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUp {
  id: string;
  userId: string;
  taskId: string | null;
  commitmentId: string | null;
  personName: string;
  topic: string;
  followUpDate: string;
  status: 'Pending' | 'Completed';
  notes: string;
  createdAt: string;
}

export interface FocusSession {
  id: string;
  userId: string;
  taskId: string | null;
  actionId: string | null;
  sessionType: FocusSessionType;
  plannedMinutes: number;
  actualMinutes: number;
  status: FocusSessionStatus;
  notes: string;
  startedAt: string;
  endedAt: string;
}

export interface ReviewEntry {
  id: string;
  userId: string;
  reviewType: ReviewType;
  periodKey: string;
  metricsSnapshot: Record<string, unknown>;
  distractions: string;
  stopAction: string;
  startAction: string;
  continueAction: string;
  nextObjective: string;
  notes: string;
  createdAt: string;
}

export interface StatusHistoryEntry {
  id: string;
  userId: string;
  taskId: string;
  fromStatus: string;
  toStatus: string;
  reason: string;
  changedAt: string;
}

export interface SystemAlert {
  id: string;
  severity: 'high' | 'medium' | 'low';
  kind:
    | 'overdue_task'
    | 'upcoming_deadline'
    | 'follow_up_due'
    | 'missing_next_action'
    | 'stuck_in_progress'
    | 'waiting_too_long'
    | 'overdue_commitment';
  title: string;
  detail: string;
  entityType: 'task' | 'commitment' | 'project';
  entityId: string;
}

export interface WorkspaceData {
  user: UserProfile;
  goals: Goal[];
  projects: Project[];
  milestones: Milestone[];
  deliverables: Deliverable[];
  tasks: Task[];
  subtasks: Subtask[];
  physicalActions: PhysicalAction[];
  taskDependencies: TaskDependency[];
  commitments: Commitment[];
  followUps: FollowUp[];
  focusSessions: FocusSession[];
  reviews: ReviewEntry[];
  statusHistory: StatusHistoryEntry[];
}
