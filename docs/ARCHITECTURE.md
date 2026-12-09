# Architecture

## Goals (from the brief)
- Simple enough for another intern to maintain; flexible enough for every IQM business unit.
- New courses, users, departments and learning paths without engineering changes.
- Role-based access enforced on the backend; versioned content; persisted progress.
- No microservices, custom video streaming or advanced agents in the MVP.

## Layers
| Layer | Files | Responsibility |
|---|---|---|
| Views | `js/views/*.js` | Render HTML from state; handle events. No data access except through `repo`. |
| Repository | `js/data/repo.js` | One data API for the whole UI: cached tables, course tree, progress, assignments, search, publish/versioning. |
| Backends | `js/data/demo-store.js`, `js/data/supabase-store.js` | Same interface. Demo = localStorage + IndexedDB; Supabase = PostgREST + RPC + Storage + Functions. |
| Domain | `js/core/scoring.js` | Pure functions: scoring, question validation, course progress. Mirrored by SQL and unit-tested. |
| AI | `js/core/ai.js` + `supabase/functions/*` | Material gathering/retrieval in the browser; LLM calls only in Edge Functions. |
| Database | `supabase/schema.sql` | Source of truth for security (RLS, RPCs, triggers). |

## Request flow: submitting a quiz
1. Learner opens `#/quiz/:id` → `repo.backend.learnerQuestions()` → RPC `get_assessment_questions` (no `correct` flags).
2. Learner submits → RPC `submit_attempt(assessment, answers)`.
3. Postgres checks visibility, final gating and attempt limits, scores (single = exact, multi = all-or-nothing), inserts the attempt and returns per-question feedback.
4. `repo.checkCompletion()` → RPC `issue_certificate` (re-verifies every lesson, knowledge check and the final).

## Data model
```mermaid
erDiagram
  TEAMS ||--o{ PROFILES : has
  ROLES ||--o{ PROFILES : grants
  TEAMS ||--o{ LEARNING_PATHS : owns
  LEARNING_PATHS ||--o{ COURSES : groups
  COURSES ||--o{ MODULES : contains
  MODULES ||--o{ LESSONS : contains
  CONTENT_ASSETS ||--o{ LESSONS : "used by"
  COURSES ||--o{ ASSESSMENTS : "final (module_id null)"
  MODULES ||--o| ASSESSMENTS : "knowledge check"
  ASSESSMENTS ||--o{ QUESTIONS : has
  ASSESSMENTS ||--o{ ATTEMPTS : receives
  PROFILES ||--o{ ATTEMPTS : makes
  PROFILES ||--o{ ENROLLMENTS : has
  COURSES ||--o{ ENROLLMENTS : has
  PROFILES ||--o{ PROGRESS : records
  LESSONS ||--o{ PROGRESS : "completed in"
  PROFILES ||--o{ CERTIFICATES : earns
  COURSES ||--o{ CERTIFICATES : awards
  COURSES ||--o{ CONTENT_VERSIONS : snapshots
  ASSIGNMENTS }o--|| COURSES : "item (course or path)"
```

* `assignments` is polymorphic by design (`target_type` user/team/all × `item_type` course/path) so a team or path assignment automatically covers new members and new courses.
* `questions.options` is JSONB (`[{id, text, correct}]`): options are always read and written with their question, so a separate table adds joins without benefit.
* `content_versions.snapshot` stores the full course tree at publish time for audit and export.

## Extending
| Change | How |
|---|---|
| New business unit | Users & teams → New team; Studio → New learning path. No code. |
| New lesson type (e.g. SCORM) | Add to the `lessons.type` check constraint, `lessonModal` in `studio.js` and `renderMedia` in `learn.js`. |
| New question type (e.g. true/false) | `scoring.js` + `submit_attempt()` + builder type dropdown. Tests first. |
| Move to Next.js | Keep `repo.js`, `scoring.js`, `ai.js` and the SQL; port `views/*` to React components. |
| External portal (P2) | Courses already carry `visibility`; build a separate public frontend reading `visibility='external'` through a dedicated RLS policy. |
