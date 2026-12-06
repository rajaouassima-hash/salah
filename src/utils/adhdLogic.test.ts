import test from 'node:test';
import assert from 'node:assert/strict';
import type { Commitment, Deliverable, Goal, Milestone, PhysicalAction, Project, Task } from '../types/adhd';
import {
  buildOperationalAlerts,
  buildReviewMetrics,
  calculateGoalProgress,
  calculateProjectProgress,
  getLocalTodayIso,
  getNextPhysicalActionForTask,
  timestampToLocalDateIso,
  toLocalDateIso,
  validateDailyPriorityAssignment,
  validateTaskStatusTransition,
} from './adhdLogic';

const makeTask = (overrides: Partial<Task>): Task => ({
  id: 't1',
  userId: 'u1',
  goalId: 'g1',
  projectId: 'p1',
  milestoneId: 'm1',
  parentTaskId: null,
  title: 'Research 20 hotels',
  description: '',
  outcome: '20 hotel emails verified',
  kind: 'Task',
  status: 'TO DO',
  priority: 'High',
  importance: 5,
  urgency: 4,
  businessImpact: 5,
  dailyPriorityRank: null,
  isMainExecution: false,
  responsiblePerson: 'Me',
  category: 'Growth',
  source: 'Manual',
  createdDate: '2026-12-01',
  startDate: '2026-12-01',
  deadline: '2026-12-10',
  estimatedMinutes: 30,
  actualMinutes: 0,
  nextPhysicalAction: 'Open Google Maps',
  completionCriteria: '20 records saved',
  completionVerified: false,
  waitingReason: '',
  waitingForPerson: '',
  followUpDate: '',
  externalCommitment: '',
  notes: '',
  attachments: [],
  completedAt: null,
  updatedAt: '2026-12-03',
  ...overrides,
});

test('WAITING transition requires reason, person/dependency, and follow-up date', () => {
  const t = makeTask({});
  assert.equal(validateTaskStatusTransition(t, 'WAITING').ok, false);
  assert.equal(
    validateTaskStatusTransition(t, 'WAITING', {
      waitingReason: 'Waiting on hotel manager reply',
      waitingForPerson: 'Karim',
      followUpDate: '2026-12-06',
    }).ok,
    true
  );
});

test('DONE transition requires completion criteria and explicit verification', () => {
  const t = makeTask({ completionCriteria: '20 emails added', completionVerified: false });
  assert.equal(validateTaskStatusTransition(t, 'DONE').ok, false);
  assert.equal(
    validateTaskStatusTransition(t, 'DONE', { completionVerified: true }).ok,
    true
  );
});

test('enforces maximum of 3 daily priorities and rejects invalid ranks or DONE tasks', () => {
  const tasks = [
    makeTask({ id: 't1', dailyPriorityRank: 1 }),
    makeTask({ id: 't2', dailyPriorityRank: 2 }),
    makeTask({ id: 't3', dailyPriorityRank: 3 }),
    makeTask({ id: 't4', dailyPriorityRank: null }),
    makeTask({ id: 't5', status: 'DONE', dailyPriorityRank: null }),
  ];

  // Replaces rank 1 slot so total stays 3
  assert.equal(validateDailyPriorityAssignment(tasks, 't4', 1).ok, true);
  // Rejects invalid numeric rank
  assert.equal(
    validateDailyPriorityAssignment(tasks, 't4', 4 as unknown as 1 | 2 | 3).ok,
    false
  );
  // Rejects assigning priority to DONE task
  assert.equal(validateDailyPriorityAssignment(tasks, 't5', 1).ok, false);

  const twoRanked = [
    makeTask({ id: 't1', dailyPriorityRank: 1 }),
    makeTask({ id: 't2', dailyPriorityRank: 2 }),
    makeTask({ id: 't3', dailyPriorityRank: null }),
  ];
  assert.equal(validateDailyPriorityAssignment(twoRanked, 't3', 3).ok, true);
});

test('calculates project and goal progress from persisted items', () => {
  const goal: Goal = {
    id: 'g1',
    userId: 'u1',
    name: 'Acquire 3 B2B Clients',
    description: '',
    category: 'Business',
    strategicImportance: 5,
    targetOutcome: '3 signed contracts',
    measurementMethod: 'Signed deals',
    targetValue: 0,
    currentValue: 0,
    startDate: '2026-12-01',
    targetDate: '2027-01-15',
    status: 'Active',
    createdAt: '2026-12-01',
    updatedAt: '2026-12-03',
  };
  const project: Project = {
    id: 'p1',
    userId: 'u1',
    goalId: 'g1',
    name: 'Outbound Acquisition',
    description: '',
    objective: '100 leads',
    businessReason: 'Revenue',
    scope: 'Casablanca hotels',
    outOfScope: 'Ads',
    expectedDeliverables: 'List',
    successMetrics: '100 emails',
    startDate: '2026-12-01',
    deadline: '2026-12-20',
    ownerName: 'Me',
    contributors: '',
    requiredResources: '',
    budget: 0,
    actualSpend: 0,
    dependencies: '',
    risks: '',
    completionCriteria: 'Done',
    status: 'Active',
    isMainActive: true,
    createdAt: '2026-12-01',
    updatedAt: '2026-12-03',
  };
  const milestones: Milestone[] = [
    {
      id: 'm1',
      userId: 'u1',
      projectId: 'p1',
      name: 'Database',
      description: '',
      deliverableSummary: '100 leads',
      responsiblePerson: 'Me',
      deadline: '2026-12-10',
      successMetric: '100 rows',
      status: 'Completed',
      sortOrder: 1,
      createdAt: '2026-12-01',
    },
  ];
  const deliverables: Deliverable[] = [
    {
      id: 'd1',
      userId: 'u1',
      projectId: 'p1',
      milestoneId: 'm1',
      title: 'Prospect Sheet',
      description: '',
      completionCriteria: '100 verified',
      status: 'Verified',
      dueDate: '2026-12-10',
      completedAt: '2026-12-03',
      createdAt: '2026-12-01',
    },
  ];
  const tasks = [
    makeTask({ id: 't1', status: 'DONE' }),
    makeTask({ id: 't2', status: 'IN PROGRESS' }),
  ];

  const pProg = calculateProjectProgress('p1', tasks, milestones, deliverables);
  assert.equal(pProg.percent, 50);
  assert.equal(pProg.verifiedDeliverables, 1);
  assert.equal(calculateGoalProgress(goal, [project], tasks, milestones, deliverables), 50);
});

test('selects next physical action and detects overdue vs missed alerts cleanly', () => {
  const t = makeTask({
    id: 't1',
    status: 'TO DO',
    deadline: '2026-12-01',
    nextPhysicalAction: '',
  });
  const actions: PhysicalAction[] = [
    {
      id: 'a2',
      userId: 'u1',
      taskId: 't1',
      subtaskId: null,
      title: 'Search hotels in Casablanca',
      completionCondition: 'List visible',
      estimatedMinutes: 3,
      isCompleted: false,
      completedAt: null,
      sortOrder: 2,
      isAiGenerated: false,
      createdAt: '2026-12-01',
    },
    {
      id: 'a1',
      userId: 'u1',
      taskId: 't1',
      subtaskId: null,
      title: 'Open Google Maps',
      completionCondition: 'Maps loaded',
      estimatedMinutes: 2,
      isCompleted: true,
      completedAt: '2026-12-02',
      sortOrder: 1,
      isAiGenerated: false,
      createdAt: '2026-12-01',
    },
  ];

  const next = getNextPhysicalActionForTask(t, actions);
  assert.equal(next?.id, 'a2');

  const commitments: Commitment[] = [
    {
      id: 'c1',
      userId: 'u1',
      projectId: 'p1',
      taskId: null,
      description: 'Send revised proposal',
      personInvolved: 'Atlas Hotel',
      ownerName: 'Me',
      accountabilityPartner: 'Nadia',
      commitmentType: 'Client',
      deadline: '2026-12-02',
      followUpDate: '2026-12-03',
      status: 'Open',
      nextAction: 'Export PDF',
      proofOfCompletion: '',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    },
    {
      id: 'c2',
      userId: 'u1',
      projectId: 'p1',
      taskId: null,
      description: 'Missed call window',
      personInvolved: 'Kenza',
      ownerName: 'Me',
      accountabilityPartner: '',
      commitmentType: 'Promise',
      deadline: '2026-11-30',
      followUpDate: '',
      status: 'Missed',
      nextAction: '',
      proofOfCompletion: '',
      createdAt: '2026-11-28',
      updatedAt: '2026-12-01',
    },
  ];

  const alerts = buildOperationalAlerts([t], commitments, actions, '2026-12-03');
  assert.ok(alerts.some((a) => a.kind === 'overdue_task'));
  assert.ok(alerts.some((a) => a.kind === 'overdue_commitment' && a.entityId === 'c1'));
  // Missed commitment should not keep generating active overdue alerts
  assert.equal(alerts.some((a) => a.entityId === 'c2'), false);

  const review = buildReviewMetrics([t], [], [], [], [], commitments, 45, '2026-12-03');
  assert.equal(review.overdueCount, 1);
  assert.equal(review.overdueCommitmentsCount, 1);
  assert.equal(review.missedCommitmentsCount, 1);
  assert.equal(review.focusMinutesTotal, 45);
});

test('local date helpers format YYYY-MM-DD reliably', () => {
  const sample = new Date(2026, 11, 4, 23, 45, 0);
  assert.equal(toLocalDateIso(sample), '2026-12-04');
  assert.match(getLocalTodayIso(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(timestampToLocalDateIso('2026-12-04'), '2026-12-04');
  assert.equal(timestampToLocalDateIso(null), '');
});
