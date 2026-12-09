# IQM Academy

An internal training platform for IQM's Sales, Customer Success and GTM teams. Admins and content editors build **learning paths → courses → modules → lessons → assessments** without writing code. Learners complete assigned training, take quizzes, get instant feedback, track their progress and earn certificates.

> **The end goal is not another LMS. It is to make IQM's knowledge scalable, measurable and continuously reusable.**

| | |
|---|---|
| **Scope** | All P0 + P1 requirements in the brief (P2 intentionally out of scope) |
| **Stack** | Vanilla JS SPA (no build step) · Supabase (Postgres + Auth + Storage + Edge Functions) · Anthropic API for AI |
| **Modes** | **Demo** (zero setup; data in the browser) → **Supabase** (production; add two keys) |
| **Tests** | 14 unit tests (scoring, progress rules, pilot targets) + database security tests against real Postgres |


## What's new in v3

- **Landing page:** the IQM logo is fixed in place, and each pulse of light now spreads out from the centre of the "Q". The intro paragraph, the static course counts and the decorative circle mark are gone.
- **Sign-in page:** a larger card, over a background split into IQM red, yellow and blue columns. No demo password is shown.
- **Light theme:** inside the app, switch with the sun/moon button next to your name. Dark is the default, and the landing and sign-in pages are always dark.
- **Course card images:** admins and editors can upload a cover in Studio → course → *Course card image*. With Supabase connected, **Generate with AI** creates one from the course title, and new courses created without an image get one automatically (`supabase/functions/ai-cover`, which needs `OPENAI_API_KEY`). Until then, each course shows an illustrated cover matched to its topic.
- **No demo or pilot wording** anywhere in the interface.
- **Progress persistence:** the launcher always uses http://localhost:8081, so progress saved in the browser stays in place, and data from earlier versions is migrated automatically. For progress that persists on any device or browser, connect Supabase (section 2).

### Enabling AI course images (Supabase)
```bash
supabase secrets set OPENAI_API_KEY=sk-...          # image model key, stays on the server
supabase functions deploy ai-cover
```
Re-run `supabase/schema.sql` once to add the cover columns. It's safe to re-run; existing data is kept.

## What's new in v2 (UI makeover)

v2 changes only the look. Data model, roles, routes, security and every feature from v1 stay the same.

- **Landing page** (`#/`): a full-screen WebGL shader hero, with the IQM logo built into the shader so the expanding rings sweep across and light it up. Nav pill, shimmering "Lead the market." headline, and scroll-triggered sections.
- **Sign-in page** (`#/login`): glass card with 3D tilt, travelling light beams, password visibility toggle, and demo role chips.
- **Constant dark theme** across every page, in IQM coral, amber, teal and sky blue, over a fixed ambient background.
- **Course cards** redesigned: progress bar in the path's colour, enrolled-learner avatars, due-date countdown pill.
- **Learning profile** (`#/profile`): a GitHub/LeetCode-style heat map of minutes learned per day. Darker green means more time. It folds into a 3D skyline you can orbit, and shows streaks and stats. Admins can open any learner's profile from Users & teams.
- **Admin analytics bento**: learning-minutes trend, learning events by hour of day, a lesson-completions treemap by module with a 7-day/30-day/all-time switch, and a module-mastery radar for each course.
- **Motion**: scroll-reveal and animated counters throughout, all disabled automatically when the user prefers reduced motion.

The supplied components were React/three.js/framer-motion. They're ported here to plain JavaScript, WebGL, Canvas and SVG, so the app still needs no build step. New files: `js/views/public.js`, `js/core/skyline.js`, `js/core/bento.js`, `js/core/activity.js`, `js/core/logo-data.js` and `css/makeover.css`.

---

## 1. Quick start (demo mode, 30 seconds)

```bash
cd iqm-academy
python3 -m http.server 8081        # or: npm start
# open http://localhost:8081   (or double-click "Start IQM Academy.command" on a Mac)
```

Always use port 8081. Demo-mode progress is saved in the browser per address, so switching ports starts you with an empty slate.

On the sign-in page, click **Admin**, **Content editor** or **Learner**. All demo accounts use the password `academy2026`.

Demo mode comes with the three pilot learning paths, 20 lessons, 33 questions, 7 learners and realistic progress, so the dashboards and reports already have data. To start over, run `localStorage.clear()` in the browser console and reload.

> Opening `index.html` by double-clicking also works. A local server is recommended so the embedded PDF preview behaves consistently.

---

## 2. Connect Supabase (production mode)

### Step 1: Create the project
1. Go to [supabase.com](https://supabase.com) → **New project**. Pick a region close to your users and save the database password.
2. Wait about 2 minutes for provisioning.

### Step 2: Create the database
1. Open **SQL Editor → New query**, paste the whole of `supabase/schema.sql` and click **Run**.
   This creates 17 tables, Row Level Security policies, scoring and certificate functions, and a private `course-assets` storage bucket.
2. New query → paste `supabase/seed.sql` → **Run**. This loads the three pilot learning paths, courses, lessons and assessments.
   (Both files are safe to run again.)

### Step 3: Configure authentication
1. **Authentication → Sign In / Providers → Email**: keep it enabled. Turn on *Confirm email* for production.
2. **Authentication → URL Configuration**: set **Site URL** to where you host the app (e.g. `https://academy.iqm.com`, or `http://localhost:8081` while testing) and add it to **Redirect URLs**.
3. *(Optional, recommended) Company SSO:* **Authentication → Providers → Azure** (Microsoft Entra ID) or **Google**. Enter the client ID and secret from IT, then set `SSO_PROVIDER: 'azure'` (or `'google'`) in `js/config.js`.
4. Only company emails can join. The allowed domain list lives in the database (`app_settings.allowed_email_domains`, default `{iqm.com}`) and in `js/config.js`. To change it:
   ```sql
   update public.app_settings set allowed_email_domains = '{iqm.com,iqm.io}';
   ```

### Step 4: Connect the app
Open **Project Settings → API** and copy the **Project URL** and the **anon public** key into `js/config.js`:

```js
SUPABASE_URL: 'https://YOUR-PROJECT.supabase.co',
SUPABASE_ANON_KEY: 'eyJhbGciOi…',
```

The anon key is safe in the browser because every table is protected by RLS. **Never** put the `service_role` key or an LLM key in this file.

### Step 5: Create the first administrator
1. Open the app, click **Create your account** and sign up with your IQM email (or use SSO).
2. In **SQL Editor**, run:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@iqm.com';
   ```
3. Sign out and back in. You now have the admin dashboard. From then on, use **Users & teams** in the app to set other people's roles and teams.

### Step 6: Enable the AI features (P1)
Install the [Supabase CLI](https://supabase.com/docs/guides/cli), then from the project folder:

```bash
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...      # approved LLM key, stays server-side
supabase secrets set AI_MODEL=claude-sonnet-5-5         # optional
supabase functions deploy ai-quiz
supabase functions deploy ai-assistant
```

If the functions aren't deployed, the app falls back to the built-in local drafter (questions built from the lesson text) and to extractive answers for the assistant, so nothing breaks.

### Step 7: Deploy the frontend
The app is static files, so any static host works:

* **Vercel / Netlify:** import the repo with no build command and `.` as the output directory.
* **Supabase / S3 / internal nginx:** upload the folder as-is.

Then add the production URL to Supabase **Redirect URLs** (Step 3.2).

---

## 3. What's included

### Learner
- Sign in with a company email (or SSO). Learners only see their own data.
- **Home:** assigned courses with due dates and overdue flags, a *Continue learning* card that resumes at the exact next lesson or quiz, path progress, and an average score.
- **Course catalog** and **learning paths** with filters and global search (press `/`).
- **Course player:** text lessons, embedded video (YouTube/Vimeo/Loom/Drive or an uploaded file), PDF viewer, Google Slides embeds and links. *Mark complete & continue* moves through the course in order.
- **Knowledge check** after any module that has one, and a **final assessment** that unlocks only once every module is complete.
- **Immediate feedback:** score ring, pass or fail, and a per-question review that shows the correct answers and explanations. Retakes follow each assessment's attempt limit.
- **Certificates:** issued automatically on completion, with a credential ID; print or save as PDF.
- **Course assistant (P1):** answers questions using only approved course material, and links to the lesson it came from.

### Content editor
- **Studio:** create learning paths and courses; add, rename, reorder and delete modules and lessons.
- **Lesson editor:** Text (markdown-lite with live preview) · Video · PDF · Presentation · Link. Uploads go to the private **content library** and can be reused across lessons. Text is extracted from PDFs so the AI can use it.
- **Assessment builder (modelled on Google Forms):** question cards, *Multiple choice* or *Checkboxes*, *Add option* (or press Enter), click the circle or box to mark correct answers, answer feedback, points, duplicate, reorder, delete, passing score, max attempts, shuffle. Validated before saving, with an unsaved-changes guard.
- **Generate with AI (P1):** drafts questions from a module's lessons and PDFs, or from the whole course for the final. The editor reviews and selects drafts before anything is added.
- **Submit for review:** editors can't publish; admins approve.

### Administrator
Everything an editor can do, plus:
- **Dashboard:** learners, assigned completion, average score, overdue items, completion by team and by course, recent activity, and courses awaiting review.
- **Publish:** pre-publish checks (empty modules, quizzes with no questions), a change note, and an **immutable version snapshot** (`content_versions`). There's a version history with JSON export, and an SME review flag.
- **Users & teams:** change roles and teams inline, deactivate or reactivate users, manage teams, and see each learner's progress.
- **Assignments:** assign a course or a whole learning path to a person, a team or everyone, with a due date. Path assignments automatically include courses added later.
- **Reports:** by learner, by course, by team, and by assessment (first-attempt pass rate). **Knowledge gaps** shows the hardest questions with the most common wrong answer, plus a heatmap of module mastery by team. Every view exports to CSV.

---

## 4. Architecture

```
Browser (static SPA, no build)                  Supabase
┌───────────────────────────────┐         ┌──────────────────────────────────────┐
│ views/  learn · studio ·      │         │ Auth (email + SSO, domain-restricted)│
│         quiz-builder · admin  │         │ Postgres + Row Level Security        │
│ data/repo.js  (one data API)  │──anon──▶│  RPC submit_attempt (scores in DB)   │
│   ├─ demo-store.js (browser)  │   key   │  RPC get_assessment_questions        │
│   └─ supabase-store.js        │         │  RPC issue_certificate               │
│ core/ scoring · ai · ui · seed│         │ Storage: private 'course-assets'     │
└───────────────────────────────┘         │ Edge Functions:                      │
                                          │   ai-quiz, ai-assistant              │
                                          │     └─ Anthropic API (key in server) │
                                          │   ai-cover (course card images)      │
                                          │     └─ OpenAI Images API (key in     │
                                          │        server), saves to Storage     │
                                          └──────────────────────────────────────┘
```

**Why no framework or build step?** The brief asks for something *simple enough for another intern to maintain*. There's no toolchain to install or upgrade. Every file is plain JavaScript loaded in order from `index.html`, and the UI talks to a single repository API (`js/data/repo.js`). Swapping demo mode for Supabase is a two-line config change. If IQM standardises on Next.js later, `repo.js`, `scoring.js` and the SQL carry over unchanged; only the view layer needs porting. See `docs/ARCHITECTURE.md`.

### Security model (enforced in Postgres, not the browser)
| Requirement | How |
|---|---|
| Role-based access on the backend | RLS on all 17 tables via `is_admin()` / `is_staff()`; triggers block self-promotion and stop editors publishing |
| Learners can't see answer keys | `questions` is staff-only; learners call `get_assessment_questions()`, which strips `correct` |
| Scores can't be forged | No insert policy on `attempts`; `submit_attempt()` scores inside the database |
| Certificates can't be forged | Only `issue_certificate()` writes them, after re-checking every lesson, quiz and final |
| Final assessment gating | `submit_attempt()` rejects a final until all modules are complete |
| Private employee data | Learners read only their own profile, attempts, progress and certificates |
| Internal vs external content | `courses.visibility`; learners only ever see `published` + `internal` |
| Private files | Storage objects are readable only by staff, or by learners when the file is attached to a visible lesson (signed URLs, 1 hour) |
| Company-only sign-up | `handle_new_user` trigger rejects non-allowed email domains |

---

## 5. Data model

`roles · teams · profiles · learning_paths · courses · modules · lessons · content_assets · assessments · questions · attempts · enrollments · progress · assignments · certificates · content_versions` (+ `app_settings`)

This covers every entity in the brief's §7. The schema is normalised, uses cascading deletes, enforces one knowledge check per module and one final per course, and has check constraints on enums and scores. Details and the ER diagram are in `docs/ARCHITECTURE.md`.

---

## 6. Testing

```bash
npm test                                   # 14 unit tests: scoring parity, progress rules, pilot targets, seed integrity
bash supabase/tests/run-rls-tests.sh       # schema + seed + RLS security tests on a throwaway Postgres
```

The RLS suite checks that learners can't read answer keys, forge attempts or certificates, see drafts or other learners' data, or change their role; that editors can't publish; that admins can report on everything; that the final is gated; that scoring is correct; and that both SQL files can be run twice. It expects a local Postgres on port 5499 with a stub of Supabase's `auth` and `storage` schemas (`supabase/tests/supabase-stub.sql`).

---

## 7. Project structure

```
index.html                 entry point (loads scripts in order)
css/app.css                design system, light + dark themes
js/config.js               ← Supabase URL / anon key / SSO / allowed domains
js/app.js                  shell, router, sign-in, search, theme
js/core/                   util · ui (icons, modals, toasts) · scoring · seed · ai
js/data/                   repo (single API) · demo-store · supabase-store
js/views/                  learn · studio · quiz-builder · admin
supabase/schema.sql        tables, RLS, RPCs, storage
supabase/seed.sql          pilot content (generated: npm run seed:sql)
supabase/functions/        ai-quiz · ai-assistant · ai-cover (Edge Functions)
supabase/tests/            RLS test suite
tests/                     unit tests
docs/                      ARCHITECTURE · ADMIN_GUIDE · LEARNER_GUIDE
```

---

## 8. Known limitations and roadmap

**Known limitations (MVP)**
- Published courses are edited in place. Each publish stores a snapshot for audit, but there's no draft copy running alongside the live one yet.
- The app loads every row the user is allowed to see at sign-in. That's fine for hundreds of users and courses; pagination and server-side aggregates are next for thousands.
- Progress for reading lessons is self-reported (*Mark complete*). Assessments are the verified signal.
- Demo mode keeps data in the browser, so it's for evaluation only.
- The seed lesson content is **sample content pending SME review** (Eka, Thomas and the Sales/CS leads own the real content).

**Next (P2, intentionally excluded):** gamification, recommendations by role or skill gap, an external learning portal (the `visibility='external'` separation is already in place), and HubSpot/CRM integration.

**Also planned:** draft/live course versions with restore, bulk user import, email reminders for due dates, SCORM import, and SSO-only enforcement.
