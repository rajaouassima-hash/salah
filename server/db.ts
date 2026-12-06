import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import type {
  Commitment,
  Deliverable,
  FocusSession,
  FollowUp,
  Goal,
  Milestone,
  PhysicalAction,
  Project,
  ReviewEntry,
  StatusHistoryEntry,
  Subtask,
  Task,
  TaskDependency,
  UserProfile,
  WorkspaceData,
} from '../src/types/adhd';

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  if (!salt || !key || !/^[0-9a-f]+$/i.test(key) || key.length !== 128) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(key, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function openDatabase(dbFilePath?: string): DatabaseSync {
  const resolved =
    dbFilePath ?? path.resolve(process.cwd(), 'data', 'adhd-manager.db');
  if (resolved !== ':memory:') {
    const dir = path.dirname(resolved);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  const db = new DatabaseSync(resolved);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  initSchema(db);
  return db;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Owner',
      theme TEXT NOT NULL DEFAULT 'light',
      default_focus_minutes INTEGER NOT NULL DEFAULT 25,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Business',
      strategic_importance INTEGER NOT NULL DEFAULT 3,
      target_outcome TEXT NOT NULL DEFAULT '',
      measurement_method TEXT NOT NULL DEFAULT '',
      target_value REAL NOT NULL DEFAULT 0,
      current_value REAL NOT NULL DEFAULT 0,
      start_date TEXT NOT NULL DEFAULT '',
      target_date TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      objective TEXT NOT NULL DEFAULT '',
      business_reason TEXT NOT NULL DEFAULT '',
      scope TEXT NOT NULL DEFAULT '',
      out_of_scope TEXT NOT NULL DEFAULT '',
      expected_deliverables TEXT NOT NULL DEFAULT '',
      success_metrics TEXT NOT NULL DEFAULT '',
      start_date TEXT NOT NULL DEFAULT '',
      deadline TEXT NOT NULL DEFAULT '',
      owner_name TEXT NOT NULL DEFAULT '',
      contributors TEXT NOT NULL DEFAULT '',
      required_resources TEXT NOT NULL DEFAULT '',
      budget REAL NOT NULL DEFAULT 0,
      actual_spend REAL NOT NULL DEFAULT 0,
      dependencies TEXT NOT NULL DEFAULT '',
      risks TEXT NOT NULL DEFAULT '',
      completion_criteria TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      is_main_active INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS project_members (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      member_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Contributor',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS milestones (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      deliverable_summary TEXT NOT NULL DEFAULT '',
      responsible_person TEXT NOT NULL DEFAULT '',
      deadline TEXT NOT NULL DEFAULT '',
      success_metric TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Planned',
      sort_order INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deliverables (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      milestone_id TEXT REFERENCES milestones(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      completion_criteria TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending',
      due_date TEXT NOT NULL DEFAULT '',
      completed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      milestone_id TEXT REFERENCES milestones(id) ON DELETE SET NULL,
      parent_task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      outcome TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT 'Task',
      status TEXT NOT NULL DEFAULT 'INBOX',
      priority TEXT NOT NULL DEFAULT 'Medium',
      importance INTEGER NOT NULL DEFAULT 3,
      urgency INTEGER NOT NULL DEFAULT 3,
      business_impact INTEGER NOT NULL DEFAULT 3,
      daily_priority_rank INTEGER,
      is_main_execution INTEGER NOT NULL DEFAULT 0,
      responsible_person TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'Manual',
      created_date TEXT NOT NULL,
      start_date TEXT NOT NULL DEFAULT '',
      deadline TEXT NOT NULL DEFAULT '',
      estimated_minutes INTEGER NOT NULL DEFAULT 25,
      actual_minutes INTEGER NOT NULL DEFAULT 0,
      next_physical_action TEXT NOT NULL DEFAULT '',
      completion_criteria TEXT NOT NULL DEFAULT '',
      completion_verified INTEGER NOT NULL DEFAULT 0,
      waiting_reason TEXT NOT NULL DEFAULT '',
      waiting_for_person TEXT NOT NULL DEFAULT '',
      follow_up_date TEXT NOT NULL DEFAULT '',
      external_commitment TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      attachments_json TEXT NOT NULL DEFAULT '[]',
      completed_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subtasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      is_completed INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS physical_actions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      subtask_id TEXT REFERENCES subtasks(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      completion_condition TEXT NOT NULL DEFAULT '',
      estimated_minutes INTEGER NOT NULL DEFAULT 5,
      is_completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      sort_order INTEGER NOT NULL DEFAULT 1,
      is_ai_generated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS task_dependencies (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      depends_on_task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS commitments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
      description TEXT NOT NULL,
      person_involved TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      accountability_partner TEXT NOT NULL DEFAULT '',
      commitment_type TEXT NOT NULL DEFAULT 'Promise',
      deadline TEXT NOT NULL DEFAULT '',
      follow_up_date TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Open',
      next_action TEXT NOT NULL DEFAULT '',
      proof_of_completion TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS follow_ups (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
      commitment_id TEXT REFERENCES commitments(id) ON DELETE CASCADE,
      person_name TEXT NOT NULL,
      topic TEXT NOT NULL,
      follow_up_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS focus_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
      action_id TEXT REFERENCES physical_actions(id) ON DELETE SET NULL,
      session_type TEXT NOT NULL DEFAULT 'work',
      planned_minutes INTEGER NOT NULL,
      actual_minutes INTEGER NOT NULL,
      status TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      started_at TEXT NOT NULL,
      ended_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      review_type TEXT NOT NULL,
      period_key TEXT NOT NULL,
      metrics_json TEXT NOT NULL,
      distractions TEXT NOT NULL DEFAULT '',
      stop_action TEXT NOT NULL DEFAULT '',
      start_action TEXT NOT NULL DEFAULT '',
      continue_action TEXT NOT NULL DEFAULT '',
      next_objective TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      label TEXT NOT NULL,
      url_or_ref TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS status_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      changed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_interactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tool_name TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      prompt_summary TEXT NOT NULL,
      response_json TEXT NOT NULL,
      approved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);
}

export const DEMO_EMAIL = 'demo@focusos.app';
const DEMO_PASSWORD_DEFAULT = 'FocusOS2026!';

export function ensureDemoWorkspace(db: DatabaseSync): UserProfile {
  const existing = db
    .prepare(
      'SELECT id, email, name, role, theme, default_focus_minutes, created_at FROM users WHERE lower(trim(email)) = ? LIMIT 1'
    )
    .get(DEMO_EMAIL) as Record<string, unknown> | undefined;

  if (existing) {
    return mapUserRow(existing);
  }

  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const addDays = (days: number) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };

  const primaryTaken = db
    .prepare('SELECT id FROM users WHERE id = ?')
    .get('u_primary') as { id: string } | undefined;
  const userId = primaryTaken ? makeId('u') : 'u_primary';
  const idSuffix = primaryTaken ? `_${userId.slice(-4)}` : '';

  db.prepare(
    `INSERT INTO users (id, email, name, password_hash, role, theme, default_focus_minutes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    userId,
    DEMO_EMAIL,
    'Alex Mercer',
    hashPassword(DEMO_PASSWORD_DEFAULT),
    'Founder',
    'light',
    25,
    now
  );

  // Seed Goal 1
  const goalId = `g_b2b${idSuffix}`;
  db.prepare(
    `INSERT INTO goals (id, user_id, name, description, category, strategic_importance, target_outcome, measurement_method, target_value, current_value, start_date, target_date, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    goalId,
    userId,
    'Acquire 3 Paying B2B Retainer Clients',
    'Build a repeatable outbound and delivery system that closes 3 high-value B2B clients.',
    'Business',
    5,
    '3 signed B2B retainer contracts',
    'Signed agreements in pipeline',
    3,
    1,
    addDays(-10),
    addDays(35),
    'Active',
    now,
    now
  );

  const goalPersonalId = `g_health${idSuffix}`;
  db.prepare(
    `INSERT INTO goals (id, user_id, name, description, category, strategic_importance, target_outcome, measurement_method, target_value, current_value, start_date, target_date, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    goalPersonalId,
    userId,
    'Consistent Morning Deep-Work Habit',
    'Complete one uninterrupted 25-minute focus session before opening email every weekday.',
    'Health & Lifestyle',
    4,
    '20 morning focus blocks completed',
    'Recorded focus sessions',
    20,
    6,
    addDays(-7),
    addDays(21),
    'Active',
    now,
    now
  );

  // Seed Main Active Project + Backlog Project
  const projId = `p_outbound${idSuffix}`;
  db.prepare(
    `INSERT INTO projects (id, user_id, goal_id, name, description, objective, business_reason, scope, out_of_scope, expected_deliverables, success_metrics, start_date, deadline, owner_name, contributors, required_resources, budget, actual_spend, dependencies, risks, completion_criteria, status, is_main_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    projId,
    userId,
    goalId,
    'Build B2B Client Acquisition System',
    'Create a clean prospect database, outreach sequence, and booking flow for hospitality & B2B brands.',
    'Generate 100 qualified B2B leads and book 8 discovery calls.',
    'Eliminate feast-or-famine revenue with predictable outbound pipeline.',
    'Casablanca & regional boutique hotels, contact verification, personalized 3-step email outreach.',
    'Paid Meta ads, cold calling, or website redesign.',
    '100 qualified hotel contacts + 3-email outreach sequence + live booking calendar.',
    '100 verified contacts, >= 35% open rate, 8 booked calls.',
    addDays(-5),
    addDays(18),
    'Alex Mercer',
    'Nadia (Copy review)',
    'Google Maps, Email verifier, Calendar booking link',
    300,
    90,
    'Booking page copy approved before sending first batch.',
    'Low reply rate if generic templates are used.',
    'All 3 milestones completed and 100 qualified prospects contacted.',
    'Active',
    1,
    now,
    now
  );

  const projBacklogId = `p_ops${idSuffix}`;
  db.prepare(
    `INSERT INTO projects (id, user_id, goal_id, name, description, objective, business_reason, scope, out_of_scope, expected_deliverables, success_metrics, start_date, deadline, owner_name, contributors, required_resources, budget, actual_spend, dependencies, risks, completion_criteria, status, is_main_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    projBacklogId,
    userId,
    goalPersonalId,
    'Automate Weekly Operations & SOPs',
    'Document repeatable onboarding checklist so client handoffs take under 20 minutes.',
    'Standardize onboarding docs and weekly review template.',
    'Protect deep-work mornings from ad-hoc admin.',
    'Onboarding checklist & invoice template.',
    'Full ERP migration.',
    '1-page onboarding SOP.',
    'Onboarding time < 20 min.',
    addDays(1),
    addDays(30),
    'Alex Mercer',
    '',
    'Notion/Docs template',
    0,
    0,
    '',
    'Scope creep during active sales sprint.',
    'SOP tested on next new client.',
    'Backlog',
    0,
    now,
    now
  );

  // Milestones
  const m1Id = `m_db${idSuffix}`;
  const m2Id = `m_outreach${idSuffix}`;
  db.prepare(
    `INSERT INTO milestones (id, user_id, project_id, name, description, deliverable_summary, responsible_person, deadline, success_metric, status, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    m1Id,
    userId,
    projId,
    'Milestone 1: Qualified Prospect Database',
    'Collect and verify decision-maker emails for target hotels.',
    '100 qualified companies in prospect sheet',
    'Alex Mercer',
    addDays(6),
    '100 verified business emails',
    'In Progress',
    1,
    now
  );

  db.prepare(
    `INSERT INTO milestones (id, user_id, project_id, name, description, deliverable_summary, responsible_person, deadline, success_metric, status, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    m2Id,
    userId,
    projId,
    'Milestone 2: Personalized Outreach Launch',
    'Draft and send tailored 3-step outreach to the verified prospect list.',
    '3-step outreach sequence sent to first 50 hotels',
    'Alex Mercer',
    addDays(14),
    '8 discovery calls booked',
    'Planned',
    2,
    now
  );

  // Deliverables
  db.prepare(
    `INSERT INTO deliverables (id, user_id, project_id, milestone_id, title, description, completion_criteria, status, due_date, completed_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `del_100${idSuffix}`,
    userId,
    projId,
    m1Id,
    '100 Qualified Hotel Companies',
    'Clean spreadsheet of boutique hotels with website, phone, and decision-maker email.',
    '100 rows with zero bounced/generic emails',
    'In Progress',
    addDays(6),
    null,
    now
  );

  // Tasks across all 6 statuses
  const mainTaskId = `t_hotels${idSuffix}`;
  const waitTaskId = `t_wait_nadia${idSuffix}`;
  db.prepare(
    `INSERT INTO tasks (id, user_id, goal_id, project_id, milestone_id, parent_task_id, title, description, outcome, kind, status, priority, importance, urgency, business_impact, daily_priority_rank, is_main_execution, responsible_person, category, source, created_date, start_date, deadline, estimated_minutes, actual_minutes, next_physical_action, completion_criteria, completion_verified, waiting_reason, waiting_for_person, follow_up_date, external_commitment, notes, attachments_json, completed_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    mainTaskId,
    userId,
    goalId,
    projId,
    m1Id,
    null,
    'Research 20 boutique hotels in Casablanca',
    'Identify boutique hotels with active websites and locate their direct contact or management email.',
    '20 verified hotel prospects added to sheet',
    'Task',
    'IN PROGRESS',
    'High',
    5,
    4,
    5,
    1,
    1,
    'Alex Mercer',
    'Lead Gen',
    'Milestone 1',
    addDays(-2),
    today,
    addDays(2),
    45,
    15,
    'Open Google Maps and search "boutique hotels in Casablanca"',
    '20 hotels logged with company name, website URL, and verified email',
    0,
    '',
    '',
    '',
    '',
    'Focus on 4-star independent hotels first.',
    '[]',
    null,
    now
  );

  db.prepare(
    `INSERT INTO tasks (id, user_id, goal_id, project_id, milestone_id, parent_task_id, title, description, outcome, kind, status, priority, importance, urgency, business_impact, daily_priority_rank, is_main_execution, responsible_person, category, source, created_date, start_date, deadline, estimated_minutes, actual_minutes, next_physical_action, completion_criteria, completion_verified, waiting_reason, waiting_for_person, follow_up_date, external_commitment, notes, attachments_json, completed_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `t_copy${idSuffix}`,
    userId,
    goalId,
    projId,
    m2Id,
    null,
    'Draft 3-email hospitality outreach sequence',
    'Short, problem-focused cold emails highlighting direct booking conversion.',
    'Approved 3-email sequence ready for batch 1',
    'Task',
    'TO DO',
    'High',
    5,
    3,
    4,
    2,
    0,
    'Alex Mercer',
    'Copywriting',
    'Milestone 2',
    addDays(-1),
    today,
    addDays(3),
    35,
    0,
    'Open blank document and write 3 subject line options',
    '3 emails under 110 words each with clear CTA',
    0,
    '',
    '',
    '',
    '',
    '',
    '[]',
    null,
    now
  );

  db.prepare(
    `INSERT INTO tasks (id, user_id, goal_id, project_id, milestone_id, parent_task_id, title, description, outcome, kind, status, priority, importance, urgency, business_impact, daily_priority_rank, is_main_execution, responsible_person, category, source, created_date, start_date, deadline, estimated_minutes, actual_minutes, next_physical_action, completion_criteria, completion_verified, waiting_reason, waiting_for_person, follow_up_date, external_commitment, notes, attachments_json, completed_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    waitTaskId,
    userId,
    goalId,
    projId,
    m2Id,
    null,
    'Confirm landing page case study metrics with Nadia',
    'Need verified ROAS numbers for the hotel booking case study snippet.',
    'Approved 2-line proof stat for outreach email #2',
    'Follow-up',
    'WAITING',
    'Medium',
    4,
    4,
    4,
    3,
    0,
    'Nadia Alami',
    'Case Study',
    'Team Slack',
    addDays(-3),
    addDays(-3),
    addDays(1),
    10,
    0,
    'Send quick 2-line message to Nadia asking for final booking lift %',
    'Case study percentage confirmed in writing',
    0,
    'Waiting for final Q3 booking analytics export',
    'Nadia Alami',
    today,
    'Promised case study proof stat before launch',
    '',
    '[]',
    null,
    now
  );

  db.prepare(
    `INSERT INTO tasks (id, user_id, goal_id, project_id, milestone_id, parent_task_id, title, description, outcome, kind, status, priority, importance, urgency, business_impact, daily_priority_rank, is_main_execution, responsible_person, category, source, created_date, start_date, deadline, estimated_minutes, actual_minutes, next_physical_action, completion_criteria, completion_verified, waiting_reason, waiting_for_person, follow_up_date, external_commitment, notes, attachments_json, completed_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `t_review_booking${idSuffix}`,
    userId,
    goalId,
    projId,
    m1Id,
    null,
    'Verify calendar booking link & reminder emails',
    'Test end-to-end 15-minute discovery slot booking from incognito browser.',
    'Zero-friction discovery call booking confirmed',
    'Task',
    'REVIEW',
    'Medium',
    4,
    3,
    4,
    null,
    0,
    'Alex Mercer',
    'Systems',
    'Milestone 1',
    addDays(-4),
    addDays(-2),
    today,
    15,
    12,
    'Submit test booking in incognito window and verify confirmation email',
    'Test invite arrives with video link and timezone',
    0,
    '',
    '',
    '',
    '',
    '',
    '[]',
    null,
    now
  );

  db.prepare(
    `INSERT INTO tasks (id, user_id, goal_id, project_id, milestone_id, parent_task_id, title, description, outcome, kind, status, priority, importance, urgency, business_impact, daily_priority_rank, is_main_execution, responsible_person, category, source, created_date, start_date, deadline, estimated_minutes, actual_minutes, next_physical_action, completion_criteria, completion_verified, waiting_reason, waiting_for_person, follow_up_date, external_commitment, notes, attachments_json, completed_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `t_done_domain${idSuffix}`,
    userId,
    goalId,
    projId,
    m1Id,
    null,
    'Configure outbound sending domain & SPF/DKIM records',
    'Warm up secondary domain for B2B outreach deliverability.',
    'SPF, DKIM, and DMARC pass DNS checks',
    'Task',
    'DONE',
    'High',
    5,
    5,
    5,
    null,
    0,
    'Alex Mercer',
    'Infrastructure',
    'Milestone 1',
    addDays(-5),
    addDays(-5),
    addDays(-1),
    30,
    25,
    'Verify DNS records in domain panel',
    'All 3 DNS records pass green verification check',
    1,
    '',
    '',
    '',
    '',
    'Verified via MXToolbox.',
    '[]',
    now,
    now
  );

  db.prepare(
    `INSERT INTO tasks (id, user_id, goal_id, project_id, milestone_id, parent_task_id, title, description, outcome, kind, status, priority, importance, urgency, business_impact, daily_priority_rank, is_main_execution, responsible_person, category, source, created_date, start_date, deadline, estimated_minutes, actual_minutes, next_physical_action, completion_criteria, completion_verified, waiting_reason, waiting_for_person, follow_up_date, external_commitment, notes, attachments_json, completed_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `t_inbox_idea${idSuffix}`,
    userId,
    null,
    null,
    null,
    null,
    'Maybe record a 2-minute Loom audit video for top 10 hotels',
    'Could differentiate our outreach if prospects see a real teardown of their booking page.',
    '',
    'Idea',
    'INBOX',
    'Low',
    3,
    2,
    4,
    null,
    0,
    'Alex Mercer',
    'Marketing',
    'Morning Walk',
    today,
    '',
    '',
    15,
    0,
    '',
    '',
    0,
    '',
    '',
    '',
    '',
    'Clarify before pulling into active sprint.',
    '[]',
    null,
    now
  );

  // Subtask & Physical Actions for mainTaskId
  const subId = `sub_contact_info${idSuffix}`;
  db.prepare(
    `INSERT INTO subtasks (id, user_id, task_id, title, is_completed, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(subId, userId, mainTaskId, 'Identify company contact information for batch 1', 0, 1, now);

  const physicalSteps = [
    {
      id: `pa_1${idSuffix}`,
      title: 'Open Google Maps in browser',
      cond: 'Google Maps tab active',
      mins: 2,
      done: 1,
      order: 1,
    },
    {
      id: `pa_2${idSuffix}`,
      title: 'Search for "boutique hotels in Casablanca"',
      cond: 'At least 20 hotel listings visible',
      mins: 2,
      done: 1,
      order: 2,
    },
    {
      id: `pa_3${idSuffix}`,
      title: 'Select the first hotel and open its official website',
      cond: 'Hotel homepage loaded',
      mins: 3,
      done: 0,
      order: 3,
    },
    {
      id: `pa_4${idSuffix}`,
      title: 'Find the contact page and copy the business email',
      cond: 'Verified email copied to clipboard',
      mins: 4,
      done: 0,
      order: 4,
    },
    {
      id: `pa_5${idSuffix}`,
      title: 'Record company name, website, and email in prospect sheet',
      cond: 'Row saved and marked as researched',
      mins: 4,
      done: 0,
      order: 5,
    },
  ];

  const insertAction = db.prepare(
    `INSERT INTO physical_actions (id, user_id, task_id, subtask_id, title, completion_condition, estimated_minutes, is_completed, completed_at, sort_order, is_ai_generated, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const s of physicalSteps) {
    insertAction.run(
      s.id,
      userId,
      mainTaskId,
      subId,
      s.title,
      s.cond,
      s.mins,
      s.done,
      s.done ? now : null,
      s.order,
      0,
      now
    );
  }

  // Commitments
  db.prepare(
    `INSERT INTO commitments (id, user_id, project_id, task_id, description, person_involved, owner_name, accountability_partner, commitment_type, deadline, follow_up_date, status, next_action, proof_of_completion, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `com_1${idSuffix}`,
    userId,
    projId,
    waitTaskId,
    'Receive final hotel booking lift % stat for outreach proof',
    'Nadia Alami',
    'Nadia Alami',
    'Alex Mercer',
    'Deliverable',
    addDays(1),
    today,
    'Waiting',
    'Ping Nadia with 2-line question on Slack',
    '',
    now,
    now
  );

  db.prepare(
    `INSERT INTO commitments (id, user_id, project_id, task_id, description, person_involved, owner_name, accountability_partner, commitment_type, deadline, follow_up_date, status, next_action, proof_of_completion, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `com_2${idSuffix}`,
    userId,
    projId,
    mainTaskId,
    'Deliver first 20 qualified Casablanca hotel prospects before 5 PM',
    'Self / Weekly Accountability',
    'Alex Mercer',
    'Nadia Alami',
    'Promise',
    today,
    today,
    'In Progress',
    'Complete physical action #3 (open first hotel website)',
    '',
    now,
    now
  );

  // Focus Session history sample
  db.prepare(
    `INSERT INTO focus_sessions (id, user_id, task_id, action_id, session_type, planned_minutes, actual_minutes, status, notes, started_at, ended_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `fs_1${idSuffix}`,
    userId,
    mainTaskId,
    `pa_2${idSuffix}`,
    'work',
    15,
    15,
    'completed',
    'Built initial search list of 20 hotels on Google Maps.',
    now,
    now
  );

  // Initial status history
  db.prepare(
    `INSERT INTO status_history (id, user_id, task_id, from_status, to_status, reason, changed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `sh_1${idSuffix}`,
    userId,
    mainTaskId,
    'TO DO',
    'IN PROGRESS',
    'Selected as main execution task for today',
    now
  );

  return getUserById(db, userId)!;
}

export function seedDefaultWorkspaceIfEmpty(db: DatabaseSync): UserProfile {
  return ensureDemoWorkspace(db);
}

export function mapUserRow(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    role: String(row.role ?? 'Owner'),
    theme: row.theme === 'dark' ? 'dark' : 'light',
    defaultFocusMinutes: Number(row.default_focus_minutes ?? 25),
    createdAt: String(row.created_at),
  };
}

export function getUserById(db: DatabaseSync, userId: string): UserProfile | null {
  const row = db
    .prepare(
      'SELECT id, email, name, role, theme, default_focus_minutes, created_at FROM users WHERE id = ?'
    )
    .get(userId) as Record<string, unknown> | undefined;
  return row ? mapUserRow(row) : null;
}

export function getWorkspaceForUser(
  db: DatabaseSync,
  userId: string
): WorkspaceData | null {
  const user = getUserById(db, userId);
  if (!user) return null;

  const goals = (
    db
      .prepare('SELECT * FROM goals WHERE user_id = ? ORDER BY strategic_importance DESC, created_at DESC')
      .all(userId) as Record<string, unknown>[]
  ).map(
    (r): Goal => ({
      id: String(r.id),
      userId: String(r.user_id),
      name: String(r.name),
      description: String(r.description),
      category: r.category as Goal['category'],
      strategicImportance: Number(r.strategic_importance),
      targetOutcome: String(r.target_outcome),
      measurementMethod: String(r.measurement_method),
      targetValue: Number(r.target_value),
      currentValue: Number(r.current_value),
      startDate: String(r.start_date),
      targetDate: String(r.target_date),
      status: r.status as Goal['status'],
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    })
  );

  const projects = (
    db
      .prepare('SELECT * FROM projects WHERE user_id = ? ORDER BY is_main_active DESC, created_at DESC')
      .all(userId) as Record<string, unknown>[]
  ).map(
    (r): Project => ({
      id: String(r.id),
      userId: String(r.user_id),
      goalId: r.goal_id ? String(r.goal_id) : null,
      name: String(r.name),
      description: String(r.description),
      objective: String(r.objective),
      businessReason: String(r.business_reason),
      scope: String(r.scope),
      outOfScope: String(r.out_of_scope),
      expectedDeliverables: String(r.expected_deliverables),
      successMetrics: String(r.success_metrics),
      startDate: String(r.start_date),
      deadline: String(r.deadline),
      ownerName: String(r.owner_name),
      contributors: String(r.contributors),
      requiredResources: String(r.required_resources),
      budget: Number(r.budget),
      actualSpend: Number(r.actual_spend),
      dependencies: String(r.dependencies),
      risks: String(r.risks),
      completionCriteria: String(r.completion_criteria),
      status: r.status as Project['status'],
      isMainActive: Boolean(r.is_main_active),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    })
  );

  const milestones = (
    db
      .prepare('SELECT * FROM milestones WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC')
      .all(userId) as Record<string, unknown>[]
  ).map(
    (r): Milestone => ({
      id: String(r.id),
      userId: String(r.user_id),
      projectId: String(r.project_id),
      name: String(r.name),
      description: String(r.description),
      deliverableSummary: String(r.deliverable_summary),
      responsiblePerson: String(r.responsible_person),
      deadline: String(r.deadline),
      successMetric: String(r.success_metric),
      status: r.status as Milestone['status'],
      sortOrder: Number(r.sort_order),
      createdAt: String(r.created_at),
    })
  );

  const deliverables = (
    db
      .prepare('SELECT * FROM deliverables WHERE user_id = ? ORDER BY created_at ASC')
      .all(userId) as Record<string, unknown>[]
  ).map(
    (r): Deliverable => ({
      id: String(r.id),
      userId: String(r.user_id),
      projectId: String(r.project_id),
      milestoneId: r.milestone_id ? String(r.milestone_id) : null,
      title: String(r.title),
      description: String(r.description),
      completionCriteria: String(r.completion_criteria),
      status: r.status as Deliverable['status'],
      dueDate: String(r.due_date),
      completedAt: r.completed_at ? String(r.completed_at) : null,
      createdAt: String(r.created_at),
    })
  );

  const tasks = (
    db
      .prepare('SELECT * FROM tasks WHERE user_id = ? ORDER BY COALESCE(daily_priority_rank, 99) ASC, updated_at DESC')
      .all(userId) as Record<string, unknown>[]
  ).map((r): Task => {
    let attachments: string[] = [];
    try {
      attachments = JSON.parse(String(r.attachments_json || '[]'));
    } catch {
      attachments = [];
    }
    return {
      id: String(r.id),
      userId: String(r.user_id),
      goalId: r.goal_id ? String(r.goal_id) : null,
      projectId: r.project_id ? String(r.project_id) : null,
      milestoneId: r.milestone_id ? String(r.milestone_id) : null,
      parentTaskId: r.parent_task_id ? String(r.parent_task_id) : null,
      title: String(r.title),
      description: String(r.description),
      outcome: String(r.outcome),
      kind: r.kind as Task['kind'],
      status: r.status as Task['status'],
      priority: r.priority as Task['priority'],
      importance: Number(r.importance),
      urgency: Number(r.urgency),
      businessImpact: Number(r.business_impact),
      dailyPriorityRank:
        r.daily_priority_rank === null || r.daily_priority_rank === undefined
          ? null
          : (Number(r.daily_priority_rank) as 1 | 2 | 3),
      isMainExecution: Boolean(r.is_main_execution),
      responsiblePerson: String(r.responsible_person),
      category: String(r.category),
      source: String(r.source),
      createdDate: String(r.created_date),
      startDate: String(r.start_date),
      deadline: String(r.deadline),
      estimatedMinutes: Number(r.estimated_minutes),
      actualMinutes: Number(r.actual_minutes),
      nextPhysicalAction: String(r.next_physical_action),
      completionCriteria: String(r.completion_criteria),
      completionVerified: Boolean(r.completion_verified),
      waitingReason: String(r.waiting_reason),
      waitingForPerson: String(r.waiting_for_person),
      followUpDate: String(r.follow_up_date),
      externalCommitment: String(r.external_commitment),
      notes: String(r.notes),
      attachments,
      completedAt: r.completed_at ? String(r.completed_at) : null,
      updatedAt: String(r.updated_at),
    };
  });

  const subtasks = (
    db
      .prepare('SELECT * FROM subtasks WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC')
      .all(userId) as Record<string, unknown>[]
  ).map(
    (r): Subtask => ({
      id: String(r.id),
      userId: String(r.user_id),
      taskId: String(r.task_id),
      title: String(r.title),
      isCompleted: Boolean(r.is_completed),
      sortOrder: Number(r.sort_order),
      createdAt: String(r.created_at),
    })
  );

  const physicalActions = (
    db
      .prepare('SELECT * FROM physical_actions WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC')
      .all(userId) as Record<string, unknown>[]
  ).map(
    (r): PhysicalAction => ({
      id: String(r.id),
      userId: String(r.user_id),
      taskId: String(r.task_id),
      subtaskId: r.subtask_id ? String(r.subtask_id) : null,
      title: String(r.title),
      completionCondition: String(r.completion_condition),
      estimatedMinutes: Number(r.estimated_minutes),
      isCompleted: Boolean(r.is_completed),
      completedAt: r.completed_at ? String(r.completed_at) : null,
      sortOrder: Number(r.sort_order),
      isAiGenerated: Boolean(r.is_ai_generated),
      createdAt: String(r.created_at),
    })
  );

  const taskDependencies = (
    db
      .prepare('SELECT * FROM task_dependencies WHERE user_id = ?')
      .all(userId) as Record<string, unknown>[]
  ).map(
    (r): TaskDependency => ({
      id: String(r.id),
      userId: String(r.user_id),
      taskId: String(r.task_id),
      dependsOnTaskId: String(r.depends_on_task_id),
      createdAt: String(r.created_at),
    })
  );

  const commitments = (
    db
      .prepare('SELECT * FROM commitments WHERE user_id = ? ORDER BY deadline ASC, created_at DESC')
      .all(userId) as Record<string, unknown>[]
  ).map(
    (r): Commitment => ({
      id: String(r.id),
      userId: String(r.user_id),
      projectId: r.project_id ? String(r.project_id) : null,
      taskId: r.task_id ? String(r.task_id) : null,
      description: String(r.description),
      personInvolved: String(r.person_involved),
      ownerName: String(r.owner_name),
      accountabilityPartner: String(r.accountability_partner),
      commitmentType: r.commitment_type as Commitment['commitmentType'],
      deadline: String(r.deadline),
      followUpDate: String(r.follow_up_date),
      status: r.status as Commitment['status'],
      nextAction: String(r.next_action),
      proofOfCompletion: String(r.proof_of_completion),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    })
  );

  const followUps = (
    db
      .prepare('SELECT * FROM follow_ups WHERE user_id = ? ORDER BY follow_up_date ASC')
      .all(userId) as Record<string, unknown>[]
  ).map(
    (r): FollowUp => ({
      id: String(r.id),
      userId: String(r.user_id),
      taskId: r.task_id ? String(r.task_id) : null,
      commitmentId: r.commitment_id ? String(r.commitment_id) : null,
      personName: String(r.person_name),
      topic: String(r.topic),
      followUpDate: String(r.follow_up_date),
      status: r.status as FollowUp['status'],
      notes: String(r.notes),
      createdAt: String(r.created_at),
    })
  );

  const focusSessions = (
    db
      .prepare('SELECT * FROM focus_sessions WHERE user_id = ? ORDER BY ended_at DESC')
      .all(userId) as Record<string, unknown>[]
  ).map(
    (r): FocusSession => ({
      id: String(r.id),
      userId: String(r.user_id),
      taskId: r.task_id ? String(r.task_id) : null,
      actionId: r.action_id ? String(r.action_id) : null,
      sessionType: r.session_type as FocusSession['sessionType'],
      plannedMinutes: Number(r.planned_minutes),
      actualMinutes: Number(r.actual_minutes),
      status: r.status as FocusSession['status'],
      notes: String(r.notes),
      startedAt: String(r.started_at),
      endedAt: String(r.ended_at),
    })
  );

  const reviews = (
    db
      .prepare('SELECT * FROM reviews WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId) as Record<string, unknown>[]
  ).map((r): ReviewEntry => {
    let snapshot: Record<string, unknown> = {};
    try {
      snapshot = JSON.parse(String(r.metrics_json || '{}'));
    } catch {
      snapshot = {};
    }
    return {
      id: String(r.id),
      userId: String(r.user_id),
      reviewType: r.review_type as ReviewEntry['reviewType'],
      periodKey: String(r.period_key),
      metricsSnapshot: snapshot,
      distractions: String(r.distractions),
      stopAction: String(r.stop_action),
      startAction: String(r.start_action),
      continueAction: String(r.continue_action),
      nextObjective: String(r.next_objective),
      notes: String(r.notes),
      createdAt: String(r.created_at),
    };
  });

  const statusHistory = (
    db
      .prepare('SELECT * FROM status_history WHERE user_id = ? ORDER BY changed_at DESC LIMIT 100')
      .all(userId) as Record<string, unknown>[]
  ).map(
    (r): StatusHistoryEntry => ({
      id: String(r.id),
      userId: String(r.user_id),
      taskId: String(r.task_id),
      fromStatus: String(r.from_status),
      toStatus: String(r.to_status),
      reason: String(r.reason),
      changedAt: String(r.changed_at),
    })
  );

  return {
    user,
    goals,
    projects,
    milestones,
    deliverables,
    tasks,
    subtasks,
    physicalActions,
    taskDependencies,
    commitments,
    followUps,
    focusSessions,
    reviews,
    statusHistory,
  };
}
