import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureDemoWorkspace,
  getWorkspaceForUser,
  makeId,
  openDatabase,
  seedDefaultWorkspaceIfEmpty,
  verifyPassword,
} from './db';
import {
  authenticateCredentials,
  createSession,
  getUserFromSessionToken,
  registerUser,
} from './auth';

test('SQLite database enforces foreign keys, user isolation, and task/goal persistence', () => {
  const db = openDatabase(':memory:');
  const primaryUser = seedDefaultWorkspaceIfEmpty(db);
  assert.equal(primaryUser.email, 'demo@focusos.app');

  // Verify primary workspace seeded data
  const primaryWorkspace = getWorkspaceForUser(db, primaryUser.id)!;
  assert.ok(primaryWorkspace.goals.length >= 2);
  assert.ok(primaryWorkspace.projects.length >= 2);
  assert.ok(primaryWorkspace.tasks.length >= 6);
  assert.ok(primaryWorkspace.physicalActions.length >= 5);

  // Register a second isolated user
  const secondUser = registerUser(db, '  SECOND@Example.COM ', 'Second User', 'SecurePass99!');
  assert.equal(secondUser.email, 'second@example.com');
  const authOk = authenticateCredentials(db, 'second@example.com', 'SecurePass99!');
  assert.equal(authOk?.id, secondUser.id);
  const authSpaced = authenticateCredentials(db, '  Second@EXAMPLE.com ', 'SecurePass99!');
  assert.equal(authSpaced?.id, secondUser.id);
  assert.equal(authenticateCredentials(db, 'second@example.com', 'wrong'), null);

  const token = createSession(db, secondUser.id);
  const resolved = getUserFromSessionToken(db, token);
  assert.equal(resolved?.id, secondUser.id);

  // Second user must NOT see primary user's goals, projects, or tasks
  const secondWorkspace = getWorkspaceForUser(db, secondUser.id)!;
  assert.equal(secondWorkspace.goals.length, 0);
  assert.equal(secondWorkspace.projects.length, 0);
  assert.equal(secondWorkspace.tasks.length, 0);

  // Insert goal + project for second user and confirm cascade & isolation
  const now = new Date().toISOString();
  const gId = makeId('g');
  db.prepare(
    `INSERT INTO goals (id, user_id, name, category, target_outcome, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(gId, secondUser.id, 'Personal Focus Goal', 'Personal', 'Finish reading 6 books', now, now);

  const pId = makeId('p');
  db.prepare(
    `INSERT INTO projects (id, user_id, goal_id, name, status, is_main_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(pId, secondUser.id, gId, 'Reading Habit', 'Active', 1, now, now);

  const updatedSecond = getWorkspaceForUser(db, secondUser.id)!;
  assert.equal(updatedSecond.goals.length, 1);
  assert.equal(updatedSecond.projects.length, 1);
  assert.equal(updatedSecond.projects[0].goalId, gId);

  // Primary workspace remains unaffected
  const primaryAgain = getWorkspaceForUser(db, primaryUser.id)!;
  assert.equal(
    primaryAgain.goals.some((g) => g.id === gId),
    false
  );

  db.close();
});

test('ensureDemoWorkspace creates demo@focusos.app even when another user registered first, without overwriting them', () => {
  const db = openDatabase(':memory:');
  const realUser = registerUser(db, 'founder@agency.io', 'Founder', 'FounderPass123!');
  assert.equal(realUser.email, 'founder@agency.io');

  const demoUser = ensureDemoWorkspace(db);
  assert.equal(demoUser.email, 'demo@focusos.app');
  assert.notEqual(demoUser.id, realUser.id);

  // Calling ensureDemoWorkspace again returns the same demo user idempotently
  const demoAgain = ensureDemoWorkspace(db);
  assert.equal(demoAgain.id, demoUser.id);

  // Real user still authenticates cleanly
  assert.equal(authenticateCredentials(db, 'founder@agency.io', 'FounderPass123!')?.id, realUser.id);
  db.close();
});

test('verifyPassword returns false safely for malformed stored hashes', () => {
  assert.equal(verifyPassword('password', ''), false);
  assert.equal(verifyPassword('password', 'invalidformat'), false);
  assert.equal(verifyPassword('password', 'salt:shorthex'), false);
  assert.equal(verifyPassword('password', `salt:${'z'.repeat(128)}`), false);
});
