# Security Summary

**Reviewed Files**: 22  
**Issues Resolved**: 6  

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Session Cookies in Cross-Site Iframe Previews | `server/auth.ts` | 52 | Session cookies did not consistently configure cross-site attributes when served behind an HTTPS reverse proxy or embedded iframe preview, causing browsers to drop the session cookie after login or reload. | High | Fixed | Added `isHttpsRequest()` and `buildCookieOptions()` to emit `HttpOnly`, `SameSite=None`, `Secure`, and `Partitioned` cookies over HTTPS/proxied/production requests while keeping `SameSite=Lax` for plain HTTP localhost. |
| Cross-User Reference Validation | `server.ts` | 45 | Creating or updating child items (projects, milestones, deliverables, tasks, subtasks, physical actions, commitments, focus sessions, and AI plan actions) needed uniform ownership checks on referenced parent IDs. | High | Fixed | Added `assertOwned()` verification across all parent/linked IDs (`goalId`, `projectId`, `milestoneId`, `parentTaskId`, `taskId`, `subtaskId`, `actionId`, `dependsOnTaskId`) before reading or writing rows. |
| Cross-Site Mutation Guard (CSRF) | `server/auth.ts` | 194 | Cookie-authenticated `POST`, `PATCH`, and `DELETE` requests did not explicitly verify origin or custom request headers against cross-site form/fetch forgery. | Medium | Fixed | Added `verifyCsrfProtection()` in `createRequireAuth()` and `/api/auth/logout`, requiring `X-Requested-With: FocusOS` or a same-host `Origin`/`Referer` on cookie-authenticated mutations. |
| Case/Whitespace Email Lookup & Malformed Hash Handling | `server/auth.ts` | 16 | Accounts with uppercase characters or leading/trailing whitespace could fail lookup, and malformed stored password hashes in SQLite could throw during hex/scrypt verification. | Medium | Fixed | Normalized emails via `trim().toLowerCase()` with `WHERE lower(trim(email)) = ?` queries and hardened `verifyPassword()` (`server/db.ts:33`) to validate format and catch crypto errors safely. |
| Demo Workspace Account Selection | `server/db.ts` | 359 | Demo login previously selected the first row in `users` (`LIMIT 1`), which could accidentally sign someone into a real user's account if they registered before demo initialization. | High | Fixed | Replaced `LIMIT 1` with `ensureDemoWorkspace()` querying `WHERE lower(trim(email)) = 'demo@focusos.app'` and seeding only the demo workspace without touching existing user accounts. |
| Logout Cookie & Server Session Revocation | `server.ts` | 145 | Logging out needed both explicit database session deletion and matching cookie-attribute clearing so browsers reliably discard `focusos_session`. | Medium | Fixed | Added `deleteSession()` and `clearSessionCookie()` using the exact `buildCookieOptions(req)` flags on `/api/auth/logout`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Password Storage | `server/db.ts` | Uses per-user 16-byte random salt + `scryptSync` (64 bytes) and constant-time comparison (`crypto.timingSafeEqual`); password hashes are never returned in API responses. |
| API Keys & Secrets | `server/ai.ts` | `GEMINI_API_KEY` is read strictly on the backend via `process.env`, rejects placeholder values (`MY_GEMINI_API_KEY`), and is never sent to or bundled in the browser. |
| Database Queries | `server/db.ts`, `server.ts` | All SQLite operations use prepared parameterized statements with foreign keys (`PRAGMA foreign_keys = ON`) and user-scoped `WHERE user_id = ?` filters. |
| Dependency Audit | `package.json`, `bun.lock` | `bun audit` verified 260 packages with 0 known vulnerabilities. |

---

## PoC Verification

### 1. Cross-User Resource Attachment & Mutation (IDOR Prevention)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Ownership Check on Linked Parent IDs |
| Impact | High |
| Affected File | `server.ts:45` |
| Test Scenario | Authenticated User B sends `POST /api/tasks` with User A's `projectId`, `PATCH /api/tasks/:taskAId`, or `POST /api/focus-sessions` referencing User A's `taskId`. |

#### How It Was Fixed
Every create and update handler now verifies ownership of all referenced IDs via `assertOwned(db, table, id, userId)` (`SELECT id FROM <table> WHERE id = ? AND user_id = ?`) and scopes all `UPDATE`/`DELETE` queries by `user_id = ?`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User B submits a request referencing User A's `projectId` or `taskId` to `/api/tasks`, `/api/tasks/:id`, or `/api/focus-sessions`. | Enters `requireAuth` and resolves `req.authUser.id` as User B |
| 2 | Handler calls `assertOwned(db, 'projects', b.projectId, userId)` or `WHERE id = ? AND user_id = ?` at `server.ts:45`. | Query finds no row owned by User B |
| 3 | Handler immediately returns HTTP `404` JSON without reading or modifying User A's record. | **Handled Safely** |

#### Conclusion
**Fix Verified** — Verified in automated HTTP tests (`server/api.test.ts`): all cross-user create, update, commit, and focus-session requests return `404` and leave User A's workspace untouched.

---

### 2. Cross-Site Mutation Protection on Cookie Sessions

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Site Request Forgery on Cookie-Authenticated Mutations |
| Impact | Medium |
| Affected File | `server/auth.ts:194` |
| Test Scenario | A `POST /api/goals` request carrying a valid `focusos_session` cookie omits both `X-Requested-With: FocusOS` and a same-host `Origin`/`Referer`. |

#### How It Was Fixed
Cookie-authenticated state-changing requests (`POST`, `PATCH`, `DELETE`) are checked by `verifyCsrfProtection(req)` inside `createRequireAuth()` (`server/auth.ts:237`) and `/api/auth/logout`, while the frontend API client (`src/services/api.ts`) attaches `X-Requested-With: FocusOS`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Cross-site `POST /api/goals` arrives with `Cookie: focusos_session=...` and no custom header or same-host origin. | `extractSessionToken(req)` marks `viaCookie = true` |
| 2 | `createRequireAuth` calls `verifyCsrfProtection(req)` at `server/auth.ts:237`. | Returns `false` because neither `X-Requested-With: FocusOS` nor matching `Origin`/`Referer` host is present |
| 3 | Middleware responds with HTTP `403` (`Cross-site request rejected.`) before the route handler runs. | **Handled Safely** |

#### Conclusion
**Fix Verified** — Verified in `server/api.test.ts`: cookie-authenticated mutations without `X-Requested-With` or same-host origin are rejected with `403`.

---

### 3. Demo Account Isolation & Existing User Preservation

#### Summary
| Field | Value |
|---|---|
| Issue Type | Incorrect Demo Account Lookup |
| Impact | High |
| Affected File | `server/db.ts:359` |
| Test Scenario | User A (`founder@agency.io`) registers in an empty database, followed by another visitor clicking "Enter Demo Workspace" (`POST /api/auth/demo`). |

#### How It Was Fixed
`ensureDemoWorkspace(db)` explicitly queries `WHERE lower(trim(email)) = 'demo@focusos.app' LIMIT 1` instead of `SELECT id FROM users LIMIT 1`, creating and returning only the dedicated `demo@focusos.app` account.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | A visitor clicks "Enter Demo Workspace", triggering `POST /api/auth/demo`. | Calls `ensureDemoWorkspace(db)` at `server/db.ts:359` |
| 2 | `ensureDemoWorkspace` queries strictly for `lower(trim(email)) = 'demo@focusos.app'`. | Ignores `founder@agency.io` and seeds only `demo@focusos.app` |
| 3 | Session is issued exclusively for `demo@focusos.app` while `founder@agency.io` remains isolated and intact. | **Handled Safely** |

#### Conclusion
**Fix Verified** — Verified in both `server/db.test.ts` and `server/api.test.ts`: existing registered accounts are preserved and demo login always returns `demo@focusos.app`.
