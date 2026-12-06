import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import {
  authenticateCredentials,
  clearSessionCookie,
  createRequireAuth,
  createSession,
  deleteSession,
  extractSessionToken,
  getUserFromSessionToken,
  registerUser,
  setSessionCookie,
  verifyCsrfProtection,
  type AuthenticatedRequest,
} from './server/auth';
import {
  ensureDemoWorkspace,
  getUserById,
  getWorkspaceForUser,
  makeId,
  openDatabase,
} from './server/db';
import {
  breakTaskIntoPhysicalActions,
  clarifyInboxItem,
  generateProjectPlan,
  generateWeeklyAIReview,
  recommendDailyPlan,
  suggestNextAction,
} from './server/ai';
import {
  getLocalTodayIso,
  validateDailyPriorityAssignment,
  validateTaskStatusTransition,
} from './src/utils/adhdLogic';
import type { Task, TaskStatus } from './src/types/adhd';

const PORT = Number(process.env.PORT || 3000);

type OwnedTable = 'goals' | 'projects' | 'milestones' | 'tasks' | 'subtasks' | 'physical_actions';

function assertOwned(
  db: DatabaseSync,
  table: OwnedTable,
  id: unknown,
  userId: string
): boolean {
  if (typeof id !== 'string' || !id.trim()) return false;
  const row = db
    .prepare(`SELECT id FROM ${table} WHERE id = ? AND user_id = ?`)
    .get(id.trim(), userId) as { id: string } | undefined;
  return Boolean(row);
}

function asFiniteNumber(val: unknown, fallback: number): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

export function createApp(db: DatabaseSync): express.Express {
  ensureDemoWorkspace(db);
  const requireAuth = createRequireAuth(db);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // --- Auth Endpoints ---
  app.get('/api/auth/session', (req, res) => {
    const { token } = extractSessionToken(req);
    const user = getUserFromSessionToken(db, token);
    res.json({ user });
  });

  app.post('/api/auth/register', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email : '';
    const name = typeof body.name === 'string' ? body.name : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email.trim() || !name.trim() || password.length < 6) {
      res.status(400).json({
        error: 'Valid email, name, and password (at least 6 characters) are required.',
      });
      return;
    }

    try {
      const user = registerUser(db, email, name, password);
      const token = createSession(db, user.id);
      setSessionCookie(res, token, req);
      res.status(201).json({ user });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to register account.';
      const status = message.toLowerCase().includes('already exists') ? 409 : 400;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = authenticateCredentials(db, email, password);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSession(db, user.id);
    setSessionCookie(res, token, req);
    res.json({ user });
  });

  app.post('/api/auth/demo', (req, res) => {
    const demoUser = ensureDemoWorkspace(db);
    const token = createSession(db, demoUser.id);
    setSessionCookie(res, token, req);
    res.json({ user: demoUser });
  });

  app.post('/api/auth/logout', (req, res) => {
    const { token, viaCookie } = extractSessionToken(req);
    if (viaCookie && !verifyCsrfProtection(req)) {
      res.status(403).json({ error: 'Cross-site request rejected.' });
      return;
    }
    deleteSession(db, token);
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  // --- Workspace State ---
  app.get('/api/workspace', requireAuth, (req: AuthenticatedRequest, res) => {
    const data = getWorkspaceForUser(db, req.authUser!.id);
    if (!data) {
      res.status(404).json({ error: 'Workspace not found.' });
      return;
    }
    res.json(data);
  });

  app.patch('/api/settings/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const b = (req.body ?? {}) as {
      name?: unknown;
      role?: unknown;
      theme?: unknown;
      defaultFocusMinutes?: unknown;
    };
    const current = getUserById(db, userId)!;
    const nextName =
      typeof b.name === 'string' && b.name.trim() ? b.name.trim() : current.name;
    const nextRole =
      typeof b.role === 'string' && b.role.trim() ? b.role.trim() : current.role;
    const nextTheme =
      b.theme === 'dark' ? 'dark' : b.theme === 'light' ? 'light' : current.theme;

    let nextFocusMins = current.defaultFocusMinutes;
    if (b.defaultFocusMinutes !== undefined) {
      const parsed = Math.round(Number(b.defaultFocusMinutes));
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 180) {
        res.status(400).json({ error: 'Default focus minutes must be between 1 and 180.' });
        return;
      }
      nextFocusMins = parsed;
    }

    db.prepare(
      `UPDATE users SET name = ?, role = ?, theme = ?, default_focus_minutes = ? WHERE id = ?`
    ).run(nextName, nextRole, nextTheme, nextFocusMins, userId);

    res.json({ user: getUserById(db, userId) });
  });

  // --- Goals ---
  app.post('/api/goals', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (typeof body.name !== 'string' || !body.name.trim()) {
      res.status(400).json({ error: 'Goal name is required.' });
      return;
    }
    const id = makeId('g');
    const now = new Date().toISOString();
    const importance = Math.min(5, Math.max(1, Math.round(asFiniteNumber(body.strategicImportance, 3))));
    db.prepare(
      `INSERT INTO goals (id, user_id, name, description, category, strategic_importance, target_outcome, measurement_method, target_value, current_value, start_date, target_date, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      body.name.trim(),
      String(body.description ?? '').trim(),
      String(body.category ?? 'Business'),
      importance,
      String(body.targetOutcome ?? '').trim(),
      String(body.measurementMethod ?? '').trim(),
      asFiniteNumber(body.targetValue, 0),
      asFiniteNumber(body.currentValue, 0),
      String(body.startDate ?? getLocalTodayIso()),
      String(body.targetDate ?? ''),
      String(body.status ?? 'Active'),
      now,
      now
    );
    res.status(201).json({ id });
  });

  app.patch('/api/goals/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const { id } = req.params;
    const existing = db
      .prepare('SELECT * FROM goals WHERE id = ? AND user_id = ?')
      .get(id, userId) as Record<string, SQLInputValue> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    let nextName = existing.name;
    if (b.name !== undefined) {
      if (typeof b.name !== 'string' || !b.name.trim()) {
        res.status(400).json({ error: 'Goal name cannot be empty.' });
        return;
      }
      nextName = b.name.trim();
    }
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE goals SET name = ?, description = ?, category = ?, strategic_importance = ?, target_outcome = ?, measurement_method = ?, target_value = ?, current_value = ?, start_date = ?, target_date = ?, status = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      nextName,
      b.description !== undefined ? String(b.description) : existing.description,
      (b.category as SQLInputValue) ?? existing.category,
      b.strategicImportance !== undefined
        ? Math.min(5, Math.max(1, Math.round(asFiniteNumber(b.strategicImportance, Number(existing.strategic_importance)))))
        : existing.strategic_importance,
      b.targetOutcome !== undefined ? String(b.targetOutcome) : existing.target_outcome,
      b.measurementMethod !== undefined ? String(b.measurementMethod) : existing.measurement_method,
      b.targetValue !== undefined
        ? asFiniteNumber(b.targetValue, Number(existing.target_value))
        : existing.target_value,
      b.currentValue !== undefined
        ? asFiniteNumber(b.currentValue, Number(existing.current_value))
        : existing.current_value,
      b.startDate !== undefined ? String(b.startDate) : existing.start_date,
      b.targetDate !== undefined ? String(b.targetDate) : existing.target_date,
      (b.status as SQLInputValue) ?? existing.status,
      now,
      id,
      userId
    );
    res.json({ ok: true });
  });

  app.delete('/api/goals/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = db
      .prepare('DELETE FROM goals WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.authUser!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Projects ---
  app.post('/api/projects', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.name !== 'string' || !b.name.trim()) {
      res.status(400).json({ error: 'Project name is required.' });
      return;
    }
    if (b.goalId) {
      if (!assertOwned(db, 'goals', b.goalId, userId)) {
        res.status(404).json({ error: 'Linked goal not found.' });
        return;
      }
    }

    const id = makeId('p');
    const now = new Date().toISOString();
    const isMain = Boolean(b.isMainActive) || b.status === 'Active';
    if (isMain) {
      db.prepare(
        "UPDATE projects SET is_main_active = 0, status = CASE WHEN status = 'Active' THEN 'Backlog' ELSE status END WHERE user_id = ?"
      ).run(userId);
    }

    db.prepare(
      `INSERT INTO projects (id, user_id, goal_id, name, description, objective, business_reason, scope, out_of_scope, expected_deliverables, success_metrics, start_date, deadline, owner_name, contributors, required_resources, budget, actual_spend, dependencies, risks, completion_criteria, status, is_main_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      b.goalId ? String(b.goalId) : null,
      b.name.trim(),
      String(b.description ?? ''),
      String(b.objective ?? ''),
      String(b.businessReason ?? ''),
      String(b.scope ?? ''),
      String(b.outOfScope ?? ''),
      String(b.expectedDeliverables ?? ''),
      String(b.successMetrics ?? ''),
      String(b.startDate ?? getLocalTodayIso()),
      String(b.deadline ?? ''),
      String(b.ownerName ?? req.authUser!.name),
      String(b.contributors ?? ''),
      String(b.requiredResources ?? ''),
      asFiniteNumber(b.budget, 0),
      asFiniteNumber(b.actualSpend, 0),
      String(b.dependencies ?? ''),
      String(b.risks ?? ''),
      String(b.completionCriteria ?? ''),
      isMain ? 'Active' : String(b.status ?? 'Backlog'),
      isMain ? 1 : 0,
      now,
      now
    );

    res.status(201).json({ id });
  });

  app.patch('/api/projects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const { id } = req.params;
    const existing = db
      .prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?')
      .get(id, userId) as Record<string, SQLInputValue> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    const b = (req.body ?? {}) as Record<string, unknown>;
    if (b.goalId) {
      if (!assertOwned(db, 'goals', b.goalId, userId)) {
        res.status(404).json({ error: 'Linked goal not found.' });
        return;
      }
    }

    let nextName = existing.name;
    if (b.name !== undefined) {
      if (typeof b.name !== 'string' || !b.name.trim()) {
        res.status(400).json({ error: 'Project name cannot be empty.' });
        return;
      }
      nextName = b.name.trim();
    }

    const now = new Date().toISOString();
    const requestedStatus = typeof b.status === 'string' ? b.status : String(existing.status);
    const setMain =
      b.isMainActive === true || (b.status === 'Active' && b.isMainActive !== false);

    let nextStatus = requestedStatus;
    let nextIsMain = existing.is_main_active ? 1 : 0;

    if (setMain) {
      nextStatus = 'Active';
      nextIsMain = 1;
      db.prepare(
        "UPDATE projects SET is_main_active = 0, status = CASE WHEN status = 'Active' THEN 'Backlog' ELSE status END WHERE user_id = ? AND id != ?"
      ).run(userId, id);
    } else if (b.isMainActive === false || (b.status !== undefined && b.status !== 'Active')) {
      nextIsMain = 0;
      if (nextStatus === 'Active' && b.isMainActive === false) {
        nextStatus = 'Backlog';
      }
    }

    db.prepare(
      `UPDATE projects SET goal_id = ?, name = ?, description = ?, objective = ?, business_reason = ?, scope = ?, out_of_scope = ?, expected_deliverables = ?, success_metrics = ?, start_date = ?, deadline = ?, owner_name = ?, contributors = ?, required_resources = ?, budget = ?, actual_spend = ?, dependencies = ?, risks = ?, completion_criteria = ?, status = ?, is_main_active = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      b.goalId !== undefined ? (b.goalId ? String(b.goalId) : null) : existing.goal_id,
      nextName,
      b.description !== undefined ? String(b.description) : existing.description,
      b.objective !== undefined ? String(b.objective) : existing.objective,
      b.businessReason !== undefined ? String(b.businessReason) : existing.business_reason,
      b.scope !== undefined ? String(b.scope) : existing.scope,
      b.outOfScope !== undefined ? String(b.outOfScope) : existing.out_of_scope,
      b.expectedDeliverables !== undefined
        ? String(b.expectedDeliverables)
        : existing.expected_deliverables,
      b.successMetrics !== undefined ? String(b.successMetrics) : existing.success_metrics,
      b.startDate !== undefined ? String(b.startDate) : existing.start_date,
      b.deadline !== undefined ? String(b.deadline) : existing.deadline,
      b.ownerName !== undefined ? String(b.ownerName) : existing.owner_name,
      b.contributors !== undefined ? String(b.contributors) : existing.contributors,
      b.requiredResources !== undefined
        ? String(b.requiredResources)
        : existing.required_resources,
      b.budget !== undefined ? asFiniteNumber(b.budget, Number(existing.budget)) : existing.budget,
      b.actualSpend !== undefined
        ? asFiniteNumber(b.actualSpend, Number(existing.actual_spend))
        : existing.actual_spend,
      b.dependencies !== undefined ? String(b.dependencies) : existing.dependencies,
      b.risks !== undefined ? String(b.risks) : existing.risks,
      b.completionCriteria !== undefined
        ? String(b.completionCriteria)
        : existing.completion_criteria,
      nextStatus,
      nextIsMain,
      now,
      id,
      userId
    );
    res.json({ ok: true });
  });

  app.delete('/api/projects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = db
      .prepare('DELETE FROM projects WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.authUser!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Milestones ---
  app.post('/api/milestones', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.projectId !== 'string' || typeof b.name !== 'string' || !b.projectId || !b.name.trim()) {
      res.status(400).json({ error: 'Project ID and milestone name are required.' });
      return;
    }
    if (!assertOwned(db, 'projects', b.projectId, userId)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const id = makeId('m');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO milestones (id, user_id, project_id, name, description, deliverable_summary, responsible_person, deadline, success_metric, status, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      b.projectId,
      b.name.trim(),
      String(b.description ?? ''),
      String(b.deliverableSummary ?? ''),
      String(b.responsiblePerson ?? req.authUser!.name),
      String(b.deadline ?? ''),
      String(b.successMetric ?? ''),
      String(b.status ?? 'Planned'),
      asFiniteNumber(b.sortOrder, 1),
      now
    );
    res.status(201).json({ id });
  });

  app.patch('/api/milestones/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const existing = db
      .prepare('SELECT * FROM milestones WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId) as Record<string, SQLInputValue> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Milestone not found.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    let nextName = existing.name;
    if (b.name !== undefined) {
      if (typeof b.name !== 'string' || !b.name.trim()) {
        res.status(400).json({ error: 'Milestone name cannot be empty.' });
        return;
      }
      nextName = b.name.trim();
    }
    db.prepare(
      `UPDATE milestones SET name = ?, description = ?, deliverable_summary = ?, responsible_person = ?, deadline = ?, success_metric = ?, status = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      nextName,
      b.description !== undefined ? String(b.description) : existing.description,
      b.deliverableSummary !== undefined
        ? String(b.deliverableSummary)
        : existing.deliverable_summary,
      b.responsiblePerson !== undefined
        ? String(b.responsiblePerson)
        : existing.responsible_person,
      b.deadline !== undefined ? String(b.deadline) : existing.deadline,
      b.successMetric !== undefined ? String(b.successMetric) : existing.success_metric,
      (b.status as SQLInputValue) ?? existing.status,
      req.params.id,
      userId
    );
    res.json({ ok: true });
  });

  app.delete('/api/milestones/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = db
      .prepare('DELETE FROM milestones WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.authUser!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Milestone not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Deliverables ---
  app.post('/api/deliverables', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (
      typeof b.projectId !== 'string' ||
      typeof b.title !== 'string' ||
      !b.projectId ||
      !b.title.trim()
    ) {
      res.status(400).json({ error: 'Project ID and deliverable title are required.' });
      return;
    }
    if (!assertOwned(db, 'projects', b.projectId, userId)) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (b.milestoneId && !assertOwned(db, 'milestones', b.milestoneId, userId)) {
      res.status(404).json({ error: 'Linked milestone not found.' });
      return;
    }
    const id = makeId('del');
    const now = new Date().toISOString();
    const status = String(b.status ?? 'Pending');
    db.prepare(
      `INSERT INTO deliverables (id, user_id, project_id, milestone_id, title, description, completion_criteria, status, due_date, completed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      b.projectId,
      b.milestoneId ? String(b.milestoneId) : null,
      b.title.trim(),
      String(b.description ?? ''),
      String(b.completionCriteria ?? ''),
      status,
      String(b.dueDate ?? ''),
      status === 'Verified' ? now : null,
      now
    );
    res.status(201).json({ id });
  });

  app.patch('/api/deliverables/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const existing = db
      .prepare('SELECT * FROM deliverables WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId) as Record<string, SQLInputValue> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Deliverable not found.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (b.milestoneId && !assertOwned(db, 'milestones', b.milestoneId, userId)) {
      res.status(404).json({ error: 'Linked milestone not found.' });
      return;
    }
    let nextTitle = existing.title;
    if (b.title !== undefined) {
      if (typeof b.title !== 'string' || !b.title.trim()) {
        res.status(400).json({ error: 'Deliverable title cannot be empty.' });
        return;
      }
      nextTitle = b.title.trim();
    }
    const nextStatus = (b.status as SQLInputValue) ?? existing.status;
    db.prepare(
      `UPDATE deliverables SET milestone_id = ?, title = ?, description = ?, completion_criteria = ?, status = ?, due_date = ?, completed_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      b.milestoneId !== undefined
        ? b.milestoneId
          ? String(b.milestoneId)
          : null
        : existing.milestone_id,
      nextTitle,
      b.description !== undefined ? String(b.description) : existing.description,
      b.completionCriteria !== undefined
        ? String(b.completionCriteria)
        : existing.completion_criteria,
      nextStatus,
      b.dueDate !== undefined ? String(b.dueDate) : existing.due_date,
      nextStatus === 'Verified' ? (existing.completed_at as string | null) || new Date().toISOString() : null,
      req.params.id,
      userId
    );
    res.json({ ok: true });
  });

  app.delete('/api/deliverables/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = db
      .prepare('DELETE FROM deliverables WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.authUser!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Deliverable not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Tasks (Stage 1 Inbox + Stage 3 Priorities + Stage 6 Kanban) ---
  app.post('/api/tasks', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (typeof b.title !== 'string' || !b.title.trim()) {
      res.status(400).json({ error: 'Title is required.' });
      return;
    }

    if (b.goalId && !assertOwned(db, 'goals', b.goalId, userId)) {
      res.status(404).json({ error: 'Linked goal not found.' });
      return;
    }
    if (b.projectId && !assertOwned(db, 'projects', b.projectId, userId)) {
      res.status(404).json({ error: 'Linked project not found.' });
      return;
    }
    if (b.milestoneId && !assertOwned(db, 'milestones', b.milestoneId, userId)) {
      res.status(404).json({ error: 'Linked milestone not found.' });
      return;
    }
    if (b.parentTaskId && !assertOwned(db, 'tasks', b.parentTaskId, userId)) {
      res.status(404).json({ error: 'Parent task not found.' });
      return;
    }

    const status: TaskStatus = (b.status as TaskStatus) ?? 'INBOX';
    const validation = validateTaskStatusTransition(
      {
        status: 'INBOX',
        waitingReason: String(b.waitingReason ?? ''),
        waitingForPerson: String(b.waitingForPerson ?? ''),
        followUpDate: String(b.followUpDate ?? ''),
        completionCriteria: String(b.completionCriteria ?? ''),
        completionVerified: Boolean(b.completionVerified),
      },
      status
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const requestedRank =
      b.dailyPriorityRank === undefined || b.dailyPriorityRank === null
        ? null
        : (Number(b.dailyPriorityRank) as 1 | 2 | 3);

    if (requestedRank !== null) {
      if (status === 'DONE') {
        res
          .status(400)
          .json({ error: 'Completed tasks cannot be assigned as active daily priorities.' });
        return;
      }
      if (requestedRank !== 1 && requestedRank !== 2 && requestedRank !== 3) {
        res
          .status(400)
          .json({ error: 'Daily priority rank must be 1, 2, 3, or cleared.' });
        return;
      }
      const workspace = getWorkspaceForUser(db, userId)!;
      const otherActiveRanked = workspace.tasks.filter(
        (t) =>
          t.dailyPriorityRank !== null &&
          t.dailyPriorityRank !== requestedRank &&
          t.status !== 'DONE'
      );
      if (otherActiveRanked.length >= 3) {
        res.status(400).json({
          error: 'Maximum three daily priorities allowed. Clear one before adding another.',
        });
        return;
      }
      db.prepare(
        'UPDATE tasks SET daily_priority_rank = NULL WHERE user_id = ? AND daily_priority_rank = ?'
      ).run(userId, requestedRank);
    }

    const isMainExec = status !== 'DONE' && Boolean(b.isMainExecution);
    if (isMainExec) {
      db.prepare('UPDATE tasks SET is_main_execution = 0 WHERE user_id = ?').run(userId);
    }

    const id = makeId('t');
    const now = new Date().toISOString();
    const today = getLocalTodayIso();

    db.prepare(
      `INSERT INTO tasks (id, user_id, goal_id, project_id, milestone_id, parent_task_id, title, description, outcome, kind, status, priority, importance, urgency, business_impact, daily_priority_rank, is_main_execution, responsible_person, category, source, created_date, start_date, deadline, estimated_minutes, actual_minutes, next_physical_action, completion_criteria, completion_verified, waiting_reason, waiting_for_person, follow_up_date, external_commitment, notes, attachments_json, completed_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      b.goalId ? String(b.goalId) : null,
      b.projectId ? String(b.projectId) : null,
      b.milestoneId ? String(b.milestoneId) : null,
      b.parentTaskId ? String(b.parentTaskId) : null,
      b.title.trim(),
      String(b.description ?? ''),
      String(b.outcome ?? ''),
      String(b.kind ?? 'Task'),
      status,
      String(b.priority ?? 'Medium'),
      Math.min(5, Math.max(1, Math.round(asFiniteNumber(b.importance, 3)))),
      Math.min(5, Math.max(1, Math.round(asFiniteNumber(b.urgency, 3)))),
      Math.min(5, Math.max(1, Math.round(asFiniteNumber(b.businessImpact, 3)))),
      status === 'DONE' ? null : requestedRank,
      isMainExec ? 1 : 0,
      String(b.responsiblePerson ?? req.authUser!.name),
      String(b.category ?? 'General'),
      String(b.source ?? 'Quick Capture'),
      today,
      String(b.startDate ?? ''),
      String(b.deadline ?? ''),
      Math.max(1, Math.round(asFiniteNumber(b.estimatedMinutes, 25))),
      0,
      String(b.nextPhysicalAction ?? ''),
      String(b.completionCriteria ?? ''),
      b.completionVerified ? 1 : 0,
      String(b.waitingReason ?? ''),
      String(b.waitingForPerson ?? ''),
      String(b.followUpDate ?? ''),
      String(b.externalCommitment ?? ''),
      String(b.notes ?? ''),
      JSON.stringify(Array.isArray(b.attachments) ? b.attachments : []),
      status === 'DONE' ? now : null,
      now
    );

    db.prepare(
      `INSERT INTO status_history (id, user_id, task_id, from_status, to_status, reason, changed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(makeId('sh'), userId, id, 'CREATED', status, 'Initial capture', now);

    res.status(201).json({ id });
  });

  app.patch('/api/tasks/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const { id } = req.params;
    const existing = db
      .prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?')
      .get(id, userId) as Record<string, SQLInputValue> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const b = (req.body ?? {}) as Record<string, unknown>;
    if (b.goalId && !assertOwned(db, 'goals', b.goalId, userId)) {
      res.status(404).json({ error: 'Linked goal not found.' });
      return;
    }
    if (b.projectId && !assertOwned(db, 'projects', b.projectId, userId)) {
      res.status(404).json({ error: 'Linked project not found.' });
      return;
    }
    if (b.milestoneId && !assertOwned(db, 'milestones', b.milestoneId, userId)) {
      res.status(404).json({ error: 'Linked milestone not found.' });
      return;
    }
    if (b.parentTaskId) {
      if (b.parentTaskId === id || !assertOwned(db, 'tasks', b.parentTaskId, userId)) {
        res.status(404).json({ error: 'Parent task not found.' });
        return;
      }
    }

    let nextTitle = existing.title;
    if (b.title !== undefined) {
      if (typeof b.title !== 'string' || !b.title.trim()) {
        res.status(400).json({ error: 'Task title cannot be empty.' });
        return;
      }
      nextTitle = b.title.trim();
    }

    const nextStatus = (b.status ?? existing.status) as TaskStatus;
    const validation = validateTaskStatusTransition(
      {
        status: existing.status as TaskStatus,
        waitingReason: String(existing.waiting_reason ?? ''),
        waitingForPerson: String(existing.waiting_for_person ?? ''),
        followUpDate: String(existing.follow_up_date ?? ''),
        completionCriteria: String(existing.completion_criteria ?? ''),
        completionVerified: Boolean(existing.completion_verified),
      },
      nextStatus,
      {
        ...(b.waitingReason !== undefined ? { waitingReason: String(b.waitingReason) } : {}),
        ...(b.waitingForPerson !== undefined
          ? { waitingForPerson: String(b.waitingForPerson) }
          : {}),
        ...(b.followUpDate !== undefined ? { followUpDate: String(b.followUpDate) } : {}),
        ...(b.completionCriteria !== undefined
          ? { completionCriteria: String(b.completionCriteria) }
          : {}),
        ...(b.completionVerified !== undefined
          ? { completionVerified: Boolean(b.completionVerified) }
          : {}),
      }
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    // Enforce max 3 daily priorities & 1 main execution task
    let nextDailyRank = existing.daily_priority_rank as number | null;
    if (b.dailyPriorityRank !== undefined) {
      const parsedRank =
        b.dailyPriorityRank === null ? null : (Number(b.dailyPriorityRank) as 1 | 2 | 3);
      const workspace = getWorkspaceForUser(db, userId)!;
      const tasksWithTargetStatus = workspace.tasks.map((t) =>
        t.id === id ? { ...t, status: nextStatus } : t
      );
      const rankCheck = validateDailyPriorityAssignment(
        tasksWithTargetStatus as Task[],
        id,
        parsedRank
      );
      if (!rankCheck.ok) {
        res.status(400).json({ error: rankCheck.error });
        return;
      }
      if (parsedRank !== null) {
        db.prepare(
          'UPDATE tasks SET daily_priority_rank = NULL WHERE user_id = ? AND daily_priority_rank = ? AND id != ?'
        ).run(userId, parsedRank, id);
      }
      nextDailyRank = parsedRank;
    }

    let nextIsMainExec =
      b.isMainExecution !== undefined
        ? b.isMainExecution
          ? 1
          : 0
        : Number(existing.is_main_execution);

    if (nextStatus === 'DONE') {
      nextDailyRank = null;
      nextIsMainExec = 0;
    } else if (nextIsMainExec === 1) {
      db.prepare('UPDATE tasks SET is_main_execution = 0 WHERE user_id = ? AND id != ?').run(
        userId,
        id
      );
    }

    const now = new Date().toISOString();
    const completedAt =
      nextStatus === 'DONE'
        ? (existing.completed_at as string | null) || now
        : null;

    const nextCompletionVerified =
      nextStatus === 'DONE'
        ? b.completionVerified !== undefined
          ? b.completionVerified
            ? 1
            : 0
          : Number(existing.completion_verified)
        : existing.status === 'DONE'
          ? b.completionVerified === true
            ? 1
            : 0
          : b.completionVerified !== undefined
            ? b.completionVerified
              ? 1
              : 0
            : Number(existing.completion_verified);

    db.prepare(
      `UPDATE tasks SET
         goal_id = ?, project_id = ?, milestone_id = ?, parent_task_id = ?, title = ?, description = ?, outcome = ?, kind = ?,
         status = ?, priority = ?, importance = ?, urgency = ?, business_impact = ?,
         daily_priority_rank = ?, is_main_execution = ?, responsible_person = ?, category = ?,
         start_date = ?, deadline = ?, estimated_minutes = ?, actual_minutes = ?,
         next_physical_action = ?, completion_criteria = ?, completion_verified = ?,
         waiting_reason = ?, waiting_for_person = ?, follow_up_date = ?, external_commitment = ?,
         notes = ?, attachments_json = ?, completed_at = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      b.goalId !== undefined ? (b.goalId ? String(b.goalId) : null) : existing.goal_id,
      b.projectId !== undefined ? (b.projectId ? String(b.projectId) : null) : existing.project_id,
      b.milestoneId !== undefined
        ? b.milestoneId
          ? String(b.milestoneId)
          : null
        : existing.milestone_id,
      b.parentTaskId !== undefined
        ? b.parentTaskId
          ? String(b.parentTaskId)
          : null
        : existing.parent_task_id,
      nextTitle,
      b.description !== undefined ? String(b.description) : existing.description,
      b.outcome !== undefined ? String(b.outcome) : existing.outcome,
      (b.kind as SQLInputValue) ?? existing.kind,
      nextStatus,
      (b.priority as SQLInputValue) ?? existing.priority,
      b.importance !== undefined
        ? Math.min(5, Math.max(1, Math.round(asFiniteNumber(b.importance, Number(existing.importance)))))
        : existing.importance,
      b.urgency !== undefined
        ? Math.min(5, Math.max(1, Math.round(asFiniteNumber(b.urgency, Number(existing.urgency)))))
        : existing.urgency,
      b.businessImpact !== undefined
        ? Math.min(
            5,
            Math.max(1, Math.round(asFiniteNumber(b.businessImpact, Number(existing.business_impact))))
          )
        : existing.business_impact,
      nextDailyRank,
      nextIsMainExec,
      b.responsiblePerson !== undefined
        ? String(b.responsiblePerson)
        : existing.responsible_person,
      b.category !== undefined ? String(b.category) : existing.category,
      b.startDate !== undefined ? String(b.startDate) : existing.start_date,
      b.deadline !== undefined ? String(b.deadline) : existing.deadline,
      b.estimatedMinutes !== undefined
        ? Math.max(1, Math.round(asFiniteNumber(b.estimatedMinutes, Number(existing.estimated_minutes))))
        : existing.estimated_minutes,
      b.actualMinutes !== undefined
        ? Math.max(0, Math.round(asFiniteNumber(b.actualMinutes, Number(existing.actual_minutes))))
        : existing.actual_minutes,
      b.nextPhysicalAction !== undefined
        ? String(b.nextPhysicalAction)
        : existing.next_physical_action,
      b.completionCriteria !== undefined
        ? String(b.completionCriteria)
        : existing.completion_criteria,
      nextCompletionVerified,
      b.waitingReason !== undefined ? String(b.waitingReason) : existing.waiting_reason,
      b.waitingForPerson !== undefined
        ? String(b.waitingForPerson)
        : existing.waiting_for_person,
      b.followUpDate !== undefined ? String(b.followUpDate) : existing.follow_up_date,
      b.externalCommitment !== undefined
        ? String(b.externalCommitment)
        : existing.external_commitment,
      b.notes !== undefined ? String(b.notes) : existing.notes,
      b.attachments !== undefined ? JSON.stringify(b.attachments) : existing.attachments_json,
      completedAt,
      now,
      id,
      userId
    );

    if (nextStatus !== existing.status) {
      db.prepare(
        `INSERT INTO status_history (id, user_id, task_id, from_status, to_status, reason, changed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        makeId('sh'),
        userId,
        id,
        String(existing.status),
        nextStatus,
        String(b.transitionReason ?? ''),
        now
      );
    }

    res.json({ ok: true });
  });

  app.delete('/api/tasks/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = db
      .prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.authUser!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Subtasks & Physical Actions ---
  app.post('/api/subtasks', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (
      typeof b.taskId !== 'string' ||
      typeof b.title !== 'string' ||
      !b.taskId ||
      !b.title.trim()
    ) {
      res.status(400).json({ error: 'Task ID and subtask title are required.' });
      return;
    }
    if (!assertOwned(db, 'tasks', b.taskId, userId)) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const id = makeId('sub');
    db.prepare(
      `INSERT INTO subtasks (id, user_id, task_id, title, is_completed, sort_order, created_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`
    ).run(
      id,
      userId,
      b.taskId,
      b.title.trim(),
      asFiniteNumber(b.sortOrder, 1),
      new Date().toISOString()
    );
    res.status(201).json({ id });
  });

  app.patch('/api/subtasks/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const existing = db
      .prepare('SELECT * FROM subtasks WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId) as Record<string, SQLInputValue> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Subtask not found.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    let nextTitle = existing.title;
    if (b.title !== undefined) {
      if (typeof b.title !== 'string' || !b.title.trim()) {
        res.status(400).json({ error: 'Subtask title cannot be empty.' });
        return;
      }
      nextTitle = b.title.trim();
    }
    db.prepare(
      `UPDATE subtasks SET title = ?, is_completed = ?, sort_order = ? WHERE id = ? AND user_id = ?`
    ).run(
      nextTitle,
      b.isCompleted !== undefined ? (b.isCompleted ? 1 : 0) : existing.is_completed,
      b.sortOrder !== undefined
        ? asFiniteNumber(b.sortOrder, Number(existing.sort_order))
        : existing.sort_order,
      req.params.id,
      userId
    );
    res.json({ ok: true });
  });

  app.delete('/api/subtasks/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = db
      .prepare('DELETE FROM subtasks WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.authUser!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Subtask not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/physical-actions', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (
      typeof b.taskId !== 'string' ||
      typeof b.title !== 'string' ||
      !b.taskId ||
      !b.title.trim()
    ) {
      res.status(400).json({ error: 'Task ID and physical action title are required.' });
      return;
    }
    if (!assertOwned(db, 'tasks', b.taskId, userId)) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    if (b.subtaskId && !assertOwned(db, 'subtasks', b.subtaskId, userId)) {
      res.status(404).json({ error: 'Subtask not found.' });
      return;
    }
    const maxRow = db
      .prepare(
        'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM physical_actions WHERE task_id = ? AND user_id = ?'
      )
      .get(b.taskId, userId) as { max_order: number };
    const id = makeId('pa');
    db.prepare(
      `INSERT INTO physical_actions (id, user_id, task_id, subtask_id, title, completion_condition, estimated_minutes, is_completed, completed_at, sort_order, is_ai_generated, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)`
    ).run(
      id,
      userId,
      b.taskId,
      b.subtaskId ? String(b.subtaskId) : null,
      b.title.trim(),
      String(b.completionCondition ?? ''),
      Math.max(1, Math.round(asFiniteNumber(b.estimatedMinutes, 5))),
      asFiniteNumber(b.sortOrder, maxRow.max_order + 1),
      b.isAiGenerated ? 1 : 0,
      new Date().toISOString()
    );
    res.status(201).json({ id });
  });

  app.post('/api/physical-actions/batch', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const { taskId, actions, subtasks } = (req.body ?? {}) as {
      taskId?: string;
      subtasks?: Array<{ title: string }>;
      actions?: Array<{
        title: string;
        completionCondition: string;
        estimatedMinutes: number;
      }>;
    };
    if (!taskId || !Array.isArray(actions) || actions.length === 0) {
      res.status(400).json({ error: 'Task ID and approved actions array are required.' });
      return;
    }
    if (!assertOwned(db, 'tasks', taskId, userId)) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const now = new Date().toISOString();
    const maxRow = db
      .prepare(
        'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM physical_actions WHERE task_id = ? AND user_id = ?'
      )
      .get(taskId, userId) as { max_order: number };

    let firstSubId: string | null = null;
    if (Array.isArray(subtasks)) {
      subtasks.forEach((st, idx) => {
        if (!st?.title?.trim()) return;
        const sId = makeId('sub');
        if (idx === 0) firstSubId = sId;
        db.prepare(
          `INSERT INTO subtasks (id, user_id, task_id, title, is_completed, sort_order, created_at)
           VALUES (?, ?, ?, ?, 0, ?, ?)`
        ).run(sId, userId, taskId, st.title.trim(), idx + 1, now);
      });
    }

    const insert = db.prepare(
      `INSERT INTO physical_actions (id, user_id, task_id, subtask_id, title, completion_condition, estimated_minutes, is_completed, completed_at, sort_order, is_ai_generated, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, 1, ?)`
    );
    actions.forEach((act, idx) => {
      if (!act?.title?.trim()) return;
      insert.run(
        makeId('pa'),
        userId,
        taskId,
        firstSubId,
        act.title.trim(),
        String(act.completionCondition ?? ''),
        Math.max(1, Math.round(asFiniteNumber(act.estimatedMinutes, 5))),
        maxRow.max_order + idx + 1,
        now
      );
    });

    if (actions[0]?.title?.trim()) {
      db.prepare(
        "UPDATE tasks SET next_physical_action = CASE WHEN next_physical_action = '' THEN ? ELSE next_physical_action END, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(actions[0].title.trim(), now, taskId, userId);
    }

    res.status(201).json({ ok: true });
  });

  app.patch('/api/physical-actions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const existing = db
      .prepare('SELECT * FROM physical_actions WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId) as Record<string, SQLInputValue> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Physical action not found.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    let nextTitle = existing.title;
    if (b.title !== undefined) {
      if (typeof b.title !== 'string' || !b.title.trim()) {
        res.status(400).json({ error: 'Physical action title cannot be empty.' });
        return;
      }
      nextTitle = b.title.trim();
    }
    const now = new Date().toISOString();
    const isCompleted =
      b.isCompleted !== undefined ? Boolean(b.isCompleted) : Boolean(existing.is_completed);

    db.prepare(
      `UPDATE physical_actions SET title = ?, completion_condition = ?, estimated_minutes = ?, is_completed = ?, completed_at = ?, sort_order = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      nextTitle,
      b.completionCondition !== undefined
        ? String(b.completionCondition)
        : existing.completion_condition,
      b.estimatedMinutes !== undefined
        ? Math.max(1, Math.round(asFiniteNumber(b.estimatedMinutes, Number(existing.estimated_minutes))))
        : existing.estimated_minutes,
      isCompleted ? 1 : 0,
      isCompleted ? (existing.completed_at as string | null) || now : null,
      b.sortOrder !== undefined
        ? asFiniteNumber(b.sortOrder, Number(existing.sort_order))
        : existing.sort_order,
      req.params.id,
      userId
    );
    res.json({ ok: true });
  });

  app.post('/api/physical-actions/reorder', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const { orderedIds } = (req.body ?? {}) as { orderedIds?: unknown };
    if (!Array.isArray(orderedIds)) {
      res.status(400).json({ error: 'orderedIds array is required.' });
      return;
    }
    const stmt = db.prepare(
      'UPDATE physical_actions SET sort_order = ? WHERE id = ? AND user_id = ?'
    );
    orderedIds.forEach((id, idx) => {
      if (typeof id === 'string') {
        stmt.run(idx + 1, id, userId);
      }
    });
    res.json({ ok: true });
  });

  app.delete('/api/physical-actions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = db
      .prepare('DELETE FROM physical_actions WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.authUser!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Physical action not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Task Dependencies ---
  app.post('/api/dependencies', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const { taskId, dependsOnTaskId } = (req.body ?? {}) as {
      taskId?: string;
      dependsOnTaskId?: string;
    };
    if (!taskId || !dependsOnTaskId || taskId === dependsOnTaskId) {
      res.status(400).json({ error: 'Two distinct valid task IDs are required.' });
      return;
    }
    if (
      !assertOwned(db, 'tasks', taskId, userId) ||
      !assertOwned(db, 'tasks', dependsOnTaskId, userId)
    ) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const dup = db
      .prepare(
        'SELECT id FROM task_dependencies WHERE user_id = ? AND task_id = ? AND depends_on_task_id = ?'
      )
      .get(userId, taskId, dependsOnTaskId) as { id: string } | undefined;
    if (dup) {
      res.status(409).json({ error: 'This task dependency already exists.' });
      return;
    }
    const id = makeId('dep');
    db.prepare(
      `INSERT INTO task_dependencies (id, user_id, task_id, depends_on_task_id, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(id, userId, taskId, dependsOnTaskId, new Date().toISOString());
    res.status(201).json({ id });
  });

  app.delete('/api/dependencies/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = db
      .prepare('DELETE FROM task_dependencies WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.authUser!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Dependency not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Commitments ---
  app.post('/api/commitments', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (
      typeof b.description !== 'string' ||
      typeof b.personInvolved !== 'string' ||
      !b.description.trim() ||
      !b.personInvolved.trim()
    ) {
      res.status(400).json({ error: 'Description and involved person are required.' });
      return;
    }
    if (b.projectId && !assertOwned(db, 'projects', b.projectId, userId)) {
      res.status(404).json({ error: 'Linked project not found.' });
      return;
    }
    if (b.taskId && !assertOwned(db, 'tasks', b.taskId, userId)) {
      res.status(404).json({ error: 'Linked task not found.' });
      return;
    }
    const id = makeId('com');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO commitments (id, user_id, project_id, task_id, description, person_involved, owner_name, accountability_partner, commitment_type, deadline, follow_up_date, status, next_action, proof_of_completion, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      b.projectId ? String(b.projectId) : null,
      b.taskId ? String(b.taskId) : null,
      b.description.trim(),
      b.personInvolved.trim(),
      String(b.ownerName ?? req.authUser!.name),
      String(b.accountabilityPartner ?? ''),
      String(b.commitmentType ?? 'Promise'),
      String(b.deadline ?? ''),
      String(b.followUpDate ?? b.deadline ?? ''),
      String(b.status ?? 'Open'),
      String(b.nextAction ?? ''),
      String(b.proofOfCompletion ?? ''),
      now,
      now
    );
    res.status(201).json({ id });
  });

  app.patch('/api/commitments/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const existing = db
      .prepare('SELECT * FROM commitments WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId) as Record<string, SQLInputValue> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Commitment not found.' });
      return;
    }
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (b.projectId && !assertOwned(db, 'projects', b.projectId, userId)) {
      res.status(404).json({ error: 'Linked project not found.' });
      return;
    }
    if (b.taskId && !assertOwned(db, 'tasks', b.taskId, userId)) {
      res.status(404).json({ error: 'Linked task not found.' });
      return;
    }
    let nextDescription = existing.description;
    if (b.description !== undefined) {
      if (typeof b.description !== 'string' || !b.description.trim()) {
        res.status(400).json({ error: 'Commitment description cannot be empty.' });
        return;
      }
      nextDescription = b.description.trim();
    }
    let nextPerson = existing.person_involved;
    if (b.personInvolved !== undefined) {
      if (typeof b.personInvolved !== 'string' || !b.personInvolved.trim()) {
        res.status(400).json({ error: 'Involved person cannot be empty.' });
        return;
      }
      nextPerson = b.personInvolved.trim();
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE commitments SET project_id = ?, task_id = ?, description = ?, person_involved = ?, owner_name = ?, accountability_partner = ?, commitment_type = ?, deadline = ?, follow_up_date = ?, status = ?, next_action = ?, proof_of_completion = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      b.projectId !== undefined ? (b.projectId ? String(b.projectId) : null) : existing.project_id,
      b.taskId !== undefined ? (b.taskId ? String(b.taskId) : null) : existing.task_id,
      nextDescription,
      nextPerson,
      b.ownerName !== undefined ? String(b.ownerName) : existing.owner_name,
      b.accountabilityPartner !== undefined
        ? String(b.accountabilityPartner)
        : existing.accountability_partner,
      (b.commitmentType as SQLInputValue) ?? existing.commitment_type,
      b.deadline !== undefined ? String(b.deadline) : existing.deadline,
      b.followUpDate !== undefined ? String(b.followUpDate) : existing.follow_up_date,
      (b.status as SQLInputValue) ?? existing.status,
      b.nextAction !== undefined ? String(b.nextAction) : existing.next_action,
      b.proofOfCompletion !== undefined ? String(b.proofOfCompletion) : existing.proof_of_completion,
      now,
      req.params.id,
      userId
    );
    res.json({ ok: true });
  });

  app.delete('/api/commitments/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = db
      .prepare('DELETE FROM commitments WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.authUser!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Commitment not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Focus Sessions ---
  app.post('/api/focus-sessions', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (b.taskId && !assertOwned(db, 'tasks', b.taskId, userId)) {
      res.status(404).json({ error: 'Linked task not found.' });
      return;
    }
    if (b.actionId && !assertOwned(db, 'physical_actions', b.actionId, userId)) {
      res.status(404).json({ error: 'Linked physical action not found.' });
      return;
    }
    const id = makeId('fs');
    const now = new Date().toISOString();
    const sessionType = String(b.sessionType ?? 'work');
    const plannedMinutes = Math.max(1, Math.round(asFiniteNumber(b.plannedMinutes, 25)));
    const actualMinutes = Math.max(0, Math.round(asFiniteNumber(b.actualMinutes, 0)));

    db.prepare(
      `INSERT INTO focus_sessions (id, user_id, task_id, action_id, session_type, planned_minutes, actual_minutes, status, notes, started_at, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      b.taskId ? String(b.taskId) : null,
      b.actionId ? String(b.actionId) : null,
      sessionType,
      plannedMinutes,
      actualMinutes,
      String(b.status ?? 'completed'),
      String(b.notes ?? ''),
      String(b.startedAt ?? now),
      now
    );

    if (b.taskId && sessionType === 'work' && actualMinutes > 0) {
      db.prepare(
        'UPDATE tasks SET actual_minutes = actual_minutes + ?, updated_at = ? WHERE id = ? AND user_id = ?'
      ).run(actualMinutes, now, String(b.taskId), userId);
    }

    res.status(201).json({ id });
  });

  // --- Reviews ---
  app.post('/api/reviews', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const b = (req.body ?? {}) as Record<string, unknown>;
    const id = makeId('rev');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO reviews (id, user_id, review_type, period_key, metrics_json, distractions, stop_action, start_action, continue_action, next_objective, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      String(b.reviewType ?? 'daily'),
      String(b.periodKey ?? getLocalTodayIso()),
      JSON.stringify(b.metricsSnapshot ?? {}),
      String(b.distractions ?? ''),
      String(b.stopAction ?? ''),
      String(b.startAction ?? ''),
      String(b.continueAction ?? ''),
      String(b.nextObjective ?? ''),
      String(b.notes ?? ''),
      now
    );
    res.status(201).json({ id });
  });

  // --- Structured AI Endpoints (Gemini) ---
  app.post('/api/ai/plan-project', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { objective, goalContext } = (req.body ?? {}) as {
        objective?: string;
        goalContext?: string;
      };
      if (typeof objective !== 'string' || !objective.trim()) {
        res.status(400).json({ error: 'Project objective is required.' });
        return;
      }
      const plan = await generateProjectPlan(objective.trim(), String(goalContext ?? ''));
      db.prepare(
        `INSERT INTO ai_interactions (id, user_id, tool_name, entity_id, prompt_summary, response_json, approved, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
      ).run(
        makeId('ai'),
        req.authUser!.id,
        'plan_project',
        '',
        objective.trim().slice(0, 160),
        JSON.stringify(plan),
        new Date().toISOString()
      );
      res.json(plan);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'AI project planning failed.',
      });
    }
  });

  app.post('/api/ai/approve-project-plan', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const { goalId, plan, makeMainActive } = (req.body ?? {}) as {
      goalId?: string | null;
      makeMainActive?: boolean;
      plan?: Awaited<ReturnType<typeof generateProjectPlan>>;
    };
    if (!plan?.name?.trim()) {
      res.status(400).json({ error: 'Approved project plan payload is required.' });
      return;
    }
    if (goalId && !assertOwned(db, 'goals', goalId, userId)) {
      res.status(404).json({ error: 'Linked goal not found.' });
      return;
    }
    const now = new Date().toISOString();
    const today = getLocalTodayIso();
    const addDays = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() + Math.max(1, days));
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    const projId = makeId('p');
    const maxOffset = Math.max(
      7,
      ...(plan.milestones ?? []).map((m) => asFiniteNumber(m.deadlineOffsetDays, 7))
    );

    db.exec('BEGIN');
    try {
      if (makeMainActive) {
        db.prepare(
          "UPDATE projects SET is_main_active = 0, status = CASE WHEN status = 'Active' THEN 'Backlog' ELSE status END WHERE user_id = ?"
        ).run(userId);
      }

      db.prepare(
        `INSERT INTO projects (id, user_id, goal_id, name, description, objective, business_reason, scope, out_of_scope, expected_deliverables, success_metrics, start_date, deadline, owner_name, contributors, required_resources, budget, actual_spend, dependencies, risks, completion_criteria, status, is_main_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, '', ?, ?, ?, ?, ?, ?)`
      ).run(
        projId,
        userId,
        goalId || null,
        plan.name.trim(),
        String(plan.description ?? ''),
        String(plan.objective ?? ''),
        String(plan.businessReason ?? ''),
        String(plan.scope ?? ''),
        String(plan.outOfScope ?? ''),
        String(plan.expectedDeliverables ?? ''),
        String(plan.successMetrics ?? ''),
        today,
        addDays(maxOffset),
        req.authUser!.name,
        '',
        '',
        String(plan.risks ?? ''),
        String(plan.completionCriteria ?? ''),
        makeMainActive ? 'Active' : 'Backlog',
        makeMainActive ? 1 : 0,
        now,
        now
      );

      (plan.milestones ?? []).forEach((ms, mIdx) => {
        if (!ms?.name?.trim()) return;
        const msId = makeId('m');
        const msDeadline = addDays(asFiniteNumber(ms.deadlineOffsetDays, (mIdx + 1) * 7));
        db.prepare(
          `INSERT INTO milestones (id, user_id, project_id, name, description, deliverable_summary, responsible_person, deadline, success_metric, status, sort_order, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Planned', ?, ?)`
        ).run(
          msId,
          userId,
          projId,
          ms.name.trim(),
          String(ms.description ?? ''),
          String(ms.deliverableSummary ?? ''),
          req.authUser!.name,
          msDeadline,
          String(ms.successMetric ?? ''),
          mIdx + 1,
          now
        );

        if (ms.deliverableSummary?.trim()) {
          db.prepare(
            `INSERT INTO deliverables (id, user_id, project_id, milestone_id, title, description, completion_criteria, status, due_date, completed_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?, NULL, ?)`
          ).run(
            makeId('del'),
            userId,
            projId,
            msId,
            ms.deliverableSummary.trim(),
            String(ms.description ?? ''),
            String(ms.successMetric ?? ''),
            msDeadline,
            now
          );
        }

        (ms.tasks ?? []).forEach((t) => {
          if (!t?.title?.trim()) return;
          const tId = makeId('t');
          db.prepare(
            `INSERT INTO tasks (id, user_id, goal_id, project_id, milestone_id, parent_task_id, title, description, outcome, kind, status, priority, importance, urgency, business_impact, daily_priority_rank, is_main_execution, responsible_person, category, source, created_date, start_date, deadline, estimated_minutes, actual_minutes, next_physical_action, completion_criteria, completion_verified, waiting_reason, waiting_for_person, follow_up_date, external_commitment, notes, attachments_json, completed_at, updated_at)
             VALUES (?, ?, ?, ?, ?, NULL, ?, '', ?, 'Task', 'TO DO', 'Medium', 4, 3, 4, NULL, 0, ?, 'Project Plan', 'AI Plan', ?, ?, ?, ?, 0, ?, ?, 0, '', '', '', '', '', '[]', NULL, ?)`
          ).run(
            tId,
            userId,
            goalId || null,
            projId,
            msId,
            t.title.trim(),
            String(t.outcome ?? ''),
            req.authUser!.name,
            today,
            today,
            msDeadline,
            Math.max(1, Math.round(asFiniteNumber(t.estimatedMinutes, 25))),
            String(t.nextPhysicalAction ?? ''),
            String(t.completionCriteria ?? ''),
            now
          );
        });
      });

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to save approved project plan.',
      });
      return;
    }

    res.status(201).json({ projectId: projId });
  });

  app.post('/api/ai/break-task', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const { taskId, taskTitle, taskDescription, projectContext } = (req.body ?? {}) as {
        taskId?: string;
        taskTitle?: string;
        taskDescription?: string;
        projectContext?: string;
      };
      if (typeof taskTitle !== 'string' || !taskTitle.trim()) {
        res.status(400).json({ error: 'Task title is required.' });
        return;
      }
      if (taskId && !assertOwned(db, 'tasks', taskId, userId)) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      const breakdown = await breakTaskIntoPhysicalActions(
        taskTitle.trim(),
        String(taskDescription ?? ''),
        String(projectContext ?? '')
      );
      db.prepare(
        `INSERT INTO ai_interactions (id, user_id, tool_name, entity_id, prompt_summary, response_json, approved, created_at)
         VALUES (?, ?, 'break_task', ?, ?, ?, 0, ?)`
      ).run(
        makeId('ai'),
        userId,
        taskId ?? '',
        taskTitle.trim(),
        JSON.stringify(breakdown),
        new Date().toISOString()
      );
      res.json(breakdown);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'AI task breakdown failed.',
      });
    }
  });

  app.post('/api/ai/next-action', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const { taskId } = (req.body ?? {}) as { taskId?: string };
      const workspace = getWorkspaceForUser(db, userId)!;
      let task: Task | undefined;
      if (taskId) {
        task = workspace.tasks.find((t) => t.id === taskId);
        if (!task) {
          res.status(404).json({ error: 'Task not found.' });
          return;
        }
      } else {
        task =
          workspace.tasks.find((t) => t.isMainExecution && t.status !== 'DONE') ||
          workspace.tasks.find((t) => t.status !== 'DONE');
      }
      if (!task) {
        res.status(400).json({ error: 'No active task found to analyze.' });
        return;
      }
      const actions = workspace.physicalActions.filter((a) => a.taskId === task.id);
      const deps = workspace.taskDependencies.filter((d) => d.taskId === task.id);
      const suggestion = await suggestNextAction(task, actions, deps);
      res.json({ taskId: task.id, taskTitle: task.title, ...suggestion });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'AI next action lookup failed.',
      });
    }
  });

  app.post('/api/ai/clarify-inbox', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const { taskId, userAnswer } = (req.body ?? {}) as {
        taskId?: string;
        userAnswer?: string;
      };
      if (!taskId) {
        res.status(400).json({ error: 'Inbox item taskId is required.' });
        return;
      }
      const workspace = getWorkspaceForUser(db, userId)!;
      const item = workspace.tasks.find((t) => t.id === taskId);
      if (!item) {
        res.status(404).json({ error: 'Inbox item not found.' });
        return;
      }
      const proposal = await clarifyInboxItem(
        { title: item.title, description: item.description, kind: item.kind },
        String(userAnswer ?? ''),
        workspace.projects.map((p) => ({ id: p.id, name: p.name }))
      );
      res.json(proposal);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'AI clarification failed.',
      });
    }
  });

  app.post('/api/ai/plan-day', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const workspace = getWorkspaceForUser(db, req.authUser!.id)!;
      const todayIso = getLocalTodayIso();
      const result = await recommendDailyPlan(workspace, todayIso);
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'AI daily planning failed.',
      });
    }
  });

  app.post('/api/ai/weekly-review', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const workspace = getWorkspaceForUser(db, req.authUser!.id)!;
      const todayIso = getLocalTodayIso();
      const result = await generateWeeklyAIReview(workspace, todayIso);
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'AI weekly review failed.',
      });
    }
  });

  // Safe error handler for malformed JSON or unexpected exceptions
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON payload.' });
      return;
    }
    res.status(err.status || 500).json({ error: 'Internal server error.' });
  });

  return app;
}

async function startServer() {
  const db = openDatabase();
  const app = createApp(db);

  // --- Vite / Static Assets ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FocusOS ADHD Manager server running on http://localhost:${PORT}`);
  });
}

const currentFilePath = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFilePath) {
  startServer();
}
