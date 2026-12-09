# Administrator & content editor guide

## Roles
| Role | Can |
|---|---|
| **Administrator** | Everything: users, teams, assignments, publishing, reports, Studio |
| **Content editor** | Studio: create and edit paths, courses, lessons, assessments; submit for review |
| **Learner** | Take assigned and catalog training |

## Build a course (no code)
1. **Studio → Courses → New learning path** (once per business unit), then **New course**.
2. In the course builder:
   - Rename modules by clicking their title. Reorder with ↑ ↓. Use **Add module** for more.
   - **Add lesson** → choose *Text*, *Video*, *PDF*, *Presentation* or *Link*.
     - Text supports `## headings`, `- bullets`, `**bold**`, `[links](https://…)` and `> callouts`. Use **Preview** to check.
     - Video: paste a YouTube/Vimeo/Loom/Drive link, or upload an MP4 (up to 200 MB).
     - PDF/Presentation: upload, or pick from the **Content library**.
3. **Knowledge checks:** under any module, click **Add knowledge check** (optional per module).
4. **Final assessment:** at the bottom, **Create manually** or **Generate with AI**. Learners can take it once all modules are complete.

## Write questions (Google Forms style)
- Click a question card to edit it. Choose **Multiple choice** (one answer) or **Checkboxes** (several answers, all-or-nothing).
- Type options; press **Enter** to add the next one. Click the circle or box next to an option to mark it **correct**.
- Add **Answer feedback**; learners see it after submitting.
- Set **Passing score**, **Max attempts** (0 = unlimited) and **Shuffle** at the top. Click **Save assessment**.

## Generate questions with AI
**Generate with AI** reads the module's lessons (or the whole course for the final) plus text extracted from PDFs, and drafts questions. Untick any you don't want, then **Add selected questions**. Always review drafts before saving: AI output is a draft, not approved content.

## Publish
- Editors: **Submit for review**. Admins see these on the Dashboard.
- Admins: **Publish**. The pre-publish check lists empty modules or quizzes. Add a change note; a version snapshot is stored under **History**.
- Mark **SME review → Approved** once a subject-matter expert signs off. Until then, learners see a "pilot content" notice.

## Assign training
**Assignments** → choose a course or a whole learning path → a person, a team or everyone → an optional due date → **Assign**.

## Reports
- **By learner / course / team:** completion, status (Not started, In progress, Completed, Overdue), scores and attempts. Click a learner for their history.
- **Assessments:** average score and first-attempt pass rate.
- **Knowledge gaps:** the hardest questions with the most common wrong answer, and module mastery by team (first-attempt scores). Use these to decide what to re-teach.
- Every tab has **Export CSV**.

## Users & teams
Change a person's role or team inline. **Deactivate** blocks sign-in but keeps their records for reporting. In Supabase mode, people join by signing in with their company email; you then set their role and team.
