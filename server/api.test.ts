import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDatabase } from './db';
import { createApp } from '../server';

interface JsonResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Record<string, unknown>;
}

async function startTestServer() {
  const db = openDatabase(':memory:');
  const app = createApp(db);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    db,
    baseUrl,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    },
  };
}

class CookieClient {
  private cookie = '';

  constructor(private readonly baseUrl: string) {}

  async request(
    method: string,
    path: string,
    body?: unknown,
    extraHeaders: Record<string, string> = {},
    includeCsrf = true
  ): Promise<JsonResponse> {
    const headers: Record<string, string> = {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(includeCsrf ? { 'X-Requested-With': 'FocusOS' } : {}),
      ...(this.cookie ? { Cookie: this.cookie } : {}),
      ...extraHeaders,
    };

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const setCookieHeader = res.headers.getSetCookie?.() ?? [];
    for (const raw of setCookieHeader) {
      const firstPart = raw.split(';')[0] ?? '';
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx > 0) {
        const val = firstPart.slice(eqIdx + 1);
        this.cookie = val ? firstPart : '';
      }
    }

    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = { raw: text };
      }
    }

    const rawHeaders: http.IncomingHttpHeaders = {};
    res.headers.forEach((v, k) => {
      rawHeaders[k] = v;
    });

    return {
      status: res.status,
      headers: rawHeaders,
      body: parsed,
    };
  }
}

test('HTTP auth lifecycle: register, case-insensitive login, session persistence, logout, demo, HTTPS cookies, and CSRF', async () => {
  const srv = await startTestServer();
  try {
    const client = new CookieClient(srv.baseUrl);

    // Unauthenticated workspace check fails cleanly
    const unauth = await client.request('GET', '/api/workspace');
    assert.equal(unauth.status, 401);

    // Registration validates password length
    const weakReg = await client.request('POST', '/api/auth/register', {
      email: 'alice@example.com',
      name: 'Alice',
      password: '123',
    });
    assert.equal(weakReg.status, 400);

    // Register valid user
    const reg = await client.request('POST', '/api/auth/register', {
      email: '  Alice@Example.COM  ',
      name: 'Alice Focus',
      password: 'StrongPassword!1',
    });
    assert.equal(reg.status, 201);
    const regUser = reg.body.user as { id: string; email: string; name: string };
    assert.equal(regUser.email, 'alice@example.com');
    assert.equal((regUser as Record<string, unknown>).passwordHash, undefined);

    // Duplicate registration returns 409
    const dupReg = await client.request('POST', '/api/auth/register', {
      email: 'ALICE@example.com',
      name: 'Alice Clone',
      password: 'StrongPassword!1',
    });
    assert.equal(dupReg.status, 409);

    // Session persists across requests
    const sessionCheck = await client.request('GET', '/api/auth/session');
    assert.equal(sessionCheck.status, 200);
    assert.equal((sessionCheck.body.user as { id: string }).id, regUser.id);

    // CSRF protection rejects cookie-authenticated mutation without Origin/Referer/X-Requested-With
    const csrfBlocked = await client.request(
      'POST',
      '/api/goals',
      { name: 'Should fail CSRF' },
      {},
      false
    );
    assert.equal(csrfBlocked.status, 403);

    // Logout invalidates session token on server and clears cookie
    const logoutRes = await client.request('POST', '/api/auth/logout');
    assert.equal(logoutRes.status, 200);
    const afterLogout = await client.request('GET', '/api/workspace');
    assert.equal(afterLogout.status, 401);

    // Invalid password returns 401
    const badLogin = await client.request('POST', '/api/auth/login', {
      email: 'alice@example.com',
      password: 'wrong-password',
    });
    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.body.error, 'Invalid email or password.');

    // Login succeeds with uppercase/spaced email
    const goodLogin = await client.request('POST', '/api/auth/login', {
      email: '  ALICE@example.COM ',
      password: 'StrongPassword!1',
    });
    assert.equal(goodLogin.status, 200);
    assert.equal((goodLogin.body.user as { id: string }).id, regUser.id);

    // Demo endpoint logs into demo@focusos.app (and preserves Alice's account)
    const demoClient = new CookieClient(srv.baseUrl);
    const demoRes = await demoClient.request(
      'POST',
      '/api/auth/demo',
      {},
      { 'X-Forwarded-Proto': 'https' }
    );
    assert.equal(demoRes.status, 200);
    assert.equal((demoRes.body.user as { email: string }).email, 'demo@focusos.app');
    const setCookieStr = String(demoRes.headers['set-cookie'] ?? '');
    assert.match(setCookieStr, /SameSite=None/i);
    assert.match(setCookieStr, /Secure/i);
    assert.match(setCookieStr, /HttpOnly/i);
    assert.match(setCookieStr, /Partitioned/i);
  } finally {
    await srv.close();
  }
});

test('HTTP cross-user isolation (IDOR prevention) & ADHD execution rules enforcement', async () => {
  const srv = await startTestServer();
  try {
    const userA = new CookieClient(srv.baseUrl);
    const userB = new CookieClient(srv.baseUrl);

    await userA.request('POST', '/api/auth/register', {
      email: 'usera@example.com',
      name: 'User A',
      password: 'PasswordA1!',
    });
    await userB.request('POST', '/api/auth/register', {
      email: 'userb@example.com',
      name: 'User B',
      password: 'PasswordB1!',
    });

    // User A creates Goal + Main Project + Milestone + Task
    const gRes = await userA.request('POST', '/api/goals', {
      name: 'Grow Revenue',
      targetOutcome: '50k MRR',
    });
    assert.equal(gRes.status, 201);
    const goalIdA = gRes.body.id as string;
    assert.ok(goalIdA);

    const pRes1 = await userA.request('POST', '/api/projects', {
      goalId: goalIdA,
      name: 'Project One',
      status: 'Active',
      isMainActive: true,
    });
    assert.equal(pRes1.status, 201);
    const proj1Id = pRes1.body.id as string;
    assert.ok(proj1Id);

    // Creating a second Active/Main project automatically puts Project One into Backlog
    const pRes2 = await userA.request('POST', '/api/projects', {
      goalId: goalIdA,
      name: 'Project Two',
      isMainActive: true,
    });
    assert.equal(pRes2.status, 201);
    const proj2Id = pRes2.body.id as string;

    const wsAfterProj2 = await userA.request('GET', '/api/workspace');
    const projectsA = wsAfterProj2.body.projects as Array<{
      id: string;
      status: string;
      isMainActive: boolean;
    }>;
    assert.equal(projectsA.filter((p) => p.isMainActive).length, 1);
    assert.equal(projectsA.find((p) => p.id === proj2Id)?.isMainActive, true);
    assert.equal(projectsA.find((p) => p.id === proj1Id)?.status, 'Backlog');

    const mRes = await userA.request('POST', '/api/milestones', {
      projectId: proj1Id,
      name: 'Phase 1',
    });
    assert.equal(mRes.status, 201);
    const milestoneIdA = mRes.body.id as string;

    const tRes = await userA.request('POST', '/api/tasks', {
      projectId: proj1Id,
      milestoneId: milestoneIdA,
      title: 'Draft outreach script',
      status: 'TO DO',
      completionCriteria: 'Script approved',
    });
    assert.equal(tRes.status, 201);
    const taskAId = tRes.body.id as string;

    // User B cannot attach records to User A's goal/project/milestone/task or mutate them
    assert.equal(
      (
        await userB.request('POST', '/api/projects', {
          goalId: goalIdA,
          name: 'Hijack Goal',
        })
      ).status,
      404
    );
    assert.equal(
      (
        await userB.request('POST', '/api/tasks', {
          projectId: proj1Id,
          title: 'Hijack Project',
        })
      ).status,
      404
    );
    assert.equal(
      (
        await userB.request('PATCH', `/api/tasks/${taskAId}`, {
          title: 'Tampered',
        })
      ).status,
      404
    );
    assert.equal(
      (
        await userB.request('POST', '/api/focus-sessions', {
          taskId: taskAId,
          durationMinutes: 15,
        })
      ).status,
      404
    );
    assert.equal(
      (
        await userB.request('POST', '/api/commitments', {
          projectId: proj1Id,
          description: 'Hijack Commitment',
          personInvolved: 'Client',
        })
      ).status,
      404
    );

    // WAITING gate & DONE gate enforcement on User A's task
    const badWait = await userA.request('PATCH', `/api/tasks/${taskAId}`, {
      status: 'WAITING',
    });
    assert.equal(badWait.status, 400);

    const badDone = await userA.request('PATCH', `/api/tasks/${taskAId}`, {
      status: 'DONE',
      completionVerified: false,
    });
    assert.equal(badDone.status, 400);

    // Daily priority limit max 3 & DONE clears priority + main execution
    const t2Id = (
      await userA.request('POST', '/api/tasks', {
        title: 'Task 2',
        status: 'TO DO',
        dailyPriorityRank: 1,
      })
    ).body.id as string;
    const t3Id = (
      await userA.request('POST', '/api/tasks', {
        title: 'Task 3',
        status: 'TO DO',
        dailyPriorityRank: 2,
      })
    ).body.id as string;
    const t4Id = (
      await userA.request('POST', '/api/tasks', {
        title: 'Task 4',
        status: 'TO DO',
        dailyPriorityRank: 3,
      })
    ).body.id as string;
    assert.ok(t2Id && t3Id && t4Id);

    // Set t2 as main execution & log focus session -> DONE clears execution/priority -> reopen resets completionVerified
    await userA.request('PATCH', `/api/tasks/${t2Id}`, { isMainExecution: true });
    const fsRes = await userA.request('POST', '/api/focus-sessions', {
      taskId: t2Id,
      plannedMinutes: 25,
      actualMinutes: 25,
      sessionType: 'work',
    });
    assert.equal(fsRes.status, 201);

    const doneRes = await userA.request('PATCH', `/api/tasks/${t2Id}`, {
      status: 'DONE',
      completionCriteria: 'Done criteria met',
      completionVerified: true,
    });
    assert.equal(doneRes.status, 200);

    const wsAfterDone = await userA.request('GET', '/api/workspace');
    const doneTask = (
      wsAfterDone.body.tasks as Array<{
        id: string;
        status: string;
        dailyPriorityRank: number | null;
        isMainExecution: boolean;
        actualMinutes: number;
        completionVerified: boolean;
      }>
    ).find((t) => t.id === t2Id)!;
    assert.equal(doneTask.status, 'DONE');
    assert.equal(doneTask.dailyPriorityRank, null);
    assert.equal(doneTask.isMainExecution, false);
    assert.equal(doneTask.actualMinutes, 25);

    // Reopening clears completionVerified
    const reopenRes = await userA.request('PATCH', `/api/tasks/${t2Id}`, {
      status: 'TO DO',
    });
    assert.equal(reopenRes.status, 200);
    const wsAfterReopen = await userA.request('GET', '/api/workspace');
    const reopenedTask = (
      wsAfterReopen.body.tasks as Array<{ id: string; completionVerified: boolean }>
    ).find((t) => t.id === t2Id)!;
    assert.equal(reopenedTask.completionVerified, false);

    // Missing GEMINI_API_KEY produces a clean JSON error instead of crashing
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const aiErr = await userA.request('POST', '/api/ai/plan-day', {});
      assert.equal(aiErr.status, 502);
      assert.match(String(aiErr.body.error ?? ''), /GEMINI_API_KEY/i);
    } finally {
      if (prevKey !== undefined) {
        process.env.GEMINI_API_KEY = prevKey;
      }
    }
  } finally {
    await srv.close();
  }
});
