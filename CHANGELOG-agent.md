# StudyQuest — Agent Changelog (detailed sprint history)

This file holds the dated, forensic sprint history that used to live in `CLAUDE.md`.
Split out on 2026-06-03 to keep `CLAUDE.md` lean (it loads into context every session).
CLAUDE.md keeps the durable rules, current-state summary, and migrations list; this file
keeps the per-feature / per-commit detail. Read it for the backstory behind a feature.

---

### Recently resolved (audited 2026-05-23 — don't re-add to TODO)

- ✅ **Combo bonus → server XP** — `calculateSessionXp` and `calculateBossFightXp` both award a tiered combo bonus (+5%/+10%/+15% at 3+/4+/5+). Quiz and Boss complete routes pass `maxCombo` through.
- ✅ **`longest_streak` updates** — all three complete routes (quiz / boss / review) compute `Math.max(dbUser.longest_streak || 0, newStreak)` and persist it.
- ✅ **Quiz navigator parity** — `QuizEngine` has `scrollNavBy`, `ChevronLeft`/`ChevronRight` buttons, and a `Leave Quiz` button + confirm banner. `BossFightEngine` uses a `TrialDots` non-scrolling navigator (boss sessions are short enough that horizontal scroll isn't needed) plus a `Leave Fight` button — adequate parity by intent.
- ✅ **Dashboard hero "elegant + retro pixelated"** — shipped as part of the dashboard hero rework. See `project_dashboard_design_tokens` memory for the Tier A vs Tier B+ vocabulary.
- ✅ **Course Map visual redesign** — pixel-bordered episode chrome, boss-arena tile with ambient halo + scanlines + "BOSS DORMANT" copy, fixed-position chapter breadcrumb (NOT sticky in flow — avoids layout-shift wobble), 404 fix on `/dashboard/courses`. See "Course Map redesign" subsection below.

---

## Camp dashboard (Jan 2027)

- **The dashboard in the Pixel arcade look.** Max liked the prototype of the signed-in pages (Camp dashboard + Trail map course page) and asked for them to be built, dashboard first. `/dashboard` is now the Camp: a scene banner with the student's identity on it, Today's quest as a parchment scroll, a streak board with three lifetime numbers, one "trail" card per course, the three latest trophies.
- **Nothing invented.** Every part of the scene is a number the app already had: streak, freeze tokens, mastered topics, exam date. The quest is still `buildTodaysQuest`; only its drawing changed. Numbers that were shown before and are still shown: level, XP in level, streak, topics mastered, quizzes finished, total XP, today's XP and accuracy.
- **Left out on purpose:** the old hero's tier-drift colours and the per-course subject icons.
- **Shared kit.** `components/pixel/` holds the fonts and `pixel-app.css` for every signed-in page; the top bar is new on all of them. Other pages keep their old body until they are redrawn.
- **Removed:** `TodaysQuestCard`, `DashboardHeroCard`, `EmptyDashboardHero` (replaced by `camp/`), and with them `lib/course-subject-icon.ts` and the nav chip palette in `level-tier.ts`, which nothing else used. Git has them.
- **One courses query.** The page used to read the courses twice (cards and curriculum); it now reads them once and counts mastered topics without a join.
- **Found while building:** `.stats` was used by both the top bar and the page and the two rules fought (fixed by renaming); an off-screen canvas that is sized but never drawn stays blank in a full-page capture, so sizing now draws once regardless of visibility.
- **Checked** in Chromium at 360, 390, 700, 820, 1024, 1100, 1280 and 1440 wide, with reduced motion, and with four sample students: mid-course with an exam, a Hebrew name and course with a chapter still processing plus failed and empty courses, everything mastered with a long name, and a brand-new account. Not checked on a real iPhone or Safari.

## Pixel arcade homepage (Jan 2027)

- **New public homepage.** After six prototype rounds Max picked the Pixel arcade look and asked for it as the real "/" page. `src/app/page.tsx` now renders `components/landing/pixel/PixelHome.tsx`; signed-in users are still redirected to `/dashboard`.
- **Sections:** hero scene (canvas, real-time clock on the library tower), "A lecture goes in. A quest comes out." (three stages ending in a practice question), world map with nine stops, real screenshots of the app in four tabs, a three-question demo boss fight, spaced review camps, ranks slider, sign up.
- **Own look, scoped.** `pixel-home.css` is the prototype's stylesheet with every rule under `.pxh`; fonts come from `next/font`. Nothing leaks: `/sign-in` renders byte-identical with the stylesheet loaded.
- **Runtime without React.** `runtime/` is typed TypeScript that works on the server-rendered markup; one `Scope` per mount registers every listener, timer, frame and observer so teardown stops everything and a remount (StrictMode, client navigation) is clean.
- **Honest numbers.** Demo rewards are computed with `calculateBossFightXp`, `calculateLevel` and `LEVEL_TIERS`. The demo leaves out streak and combo bonuses, so the app pays at least what the page shows (a real flawless three-answer fight would add a 5% combo bonus).
- **No "Keep your XP" yet.** The prototype promised to carry demo XP into a new account. That needs a sign-up feature the app does not have, so the page says the XP stays on the page.
- **Reduced motion keeps the gentle animations.** The first version froze the whole page under `prefers-reduced-motion`. Max's Windows PC has animation effects off, so the preview looked dead to him, and he chose to keep gentle motion for everyone. Now only parallax, travel, shakes, flashes and smooth scrolling are dropped; scenes keep looping, counters count, and the lecture-to-quest sequence plays as fades.
- **Old landing kept, unused** (`Landing*.tsx`, `SmoothScroll`, `scrub.ts`, `useBossFightDemo.ts`) so a rollback is a one-line change in `page.tsx`. Delete once the new page has been live for a while.
- **Found while taking screenshots, not fixed here:** `DEV_UNLOCK_ALL` and `DEV_FORCE_BOSS_UNLOCK` are `true` in `dashboard/courses/[id]/page.tsx` and `api/boss-fight/route.ts`, so nothing is locked in the live app; the boss tile on the course page is cramped at 390px wide.

## One shared question engine (Jan 2027)

- Quiz, boss, review and exam were four copies of the same engine (about 5,000 lines). They now share `lib/quiz-session.ts` and `components/quiz/engine/`, and each mode file holds only what is special to it. `e2e/engines.e2e.ts` was written against the old code first, then run on the new code.
- Sharing one rule set fixed: an exam answer that was only a drawing could not be sent; a draft saved just after sending could come back later; an answer could be changed while it was being graded; options without "A." showed the first letter of their text.
- Results say "Answered with a drawing." instead of "No answer provided", and a multiple-choice question that lost its options is graded as a written one.
- Boss misses now show the explanation too. Written answers need 3 letters in every mode (was 5 outside exams).
- On Hebrew questions the Next and Prev arrows point the right way, course names keep their word order, and the exam header no longer squeezes on phones.

---

## English text on Hebrew pages (Jan 2027)

- English lines on right-to-left pages were drawn out of order ("days ago 158", "DUE 10", a full stop at the start of a sentence). One base rule in `globals.css` now lets each interface line find its own direction; course text carries `dir={contentDir(text)}`.
- Answer feedback that opens in English ("The correct answer was:") keeps that opening in one piece (`isolateEnglishLeadIn`, display only).
- Back arrows point the right way on Hebrew pages, and the Add Episode form uses the full width on phones.

---

## Daily session and phone fixes (Jan 2027)

- **Today's quest** replaced nine dashboard widgets (streak banner, exam countdown, Next Best Action, review, runes, mission, Grimoire, today-stats strip, Quest Board). With the sample student the dashboard went from 3,554 px to about 1,900 px at 390 px wide. `study-plan.ts` and `next-best-action.ts` are gone with them.
- "Today" is the student's local study day everywhere on the dashboard; the old stats strip and exam countdown used UTC.
- **Text under 12 px** is gone from the signed-in app; labels that used the pixel font below 12 px now use the sans font. The public landing page was left alone.
- **Course page:** only the current topic ("Up next") and a ready boss keep the pixel frame. Untouched topics say "New", not "Locked". Delete course moved into a settings menu.
- **Phones:** the boss button sits under its text, and quiz, review and exam put Submit on its own row above Prev and Next (they overlapped before).
- **Profile activity chart** built its days from local midnight but read them as UTC, so east of UTC every bar was a day off and hydration failed. It now uses UTC throughout, like its data.

---

## Safety net (Dec 2026)

- **Typed database.** `scripts/generate-db-types.mjs` builds a throwaway database from the migrations and writes `database.types.ts`; both Supabase clients use it. All 122 `any` lint errors are gone. A wrong column name (the cause of the 0% dashboard bug) is now a type error.
- **Paid-twice fix for the remaining modes.** Review, rune and Feynman completion checked `completed_at`/`status` and then wrote, so simultaneous requests could each pay. They now claim the session with a conditional update, like quiz/boss/exam, and add XP only through `increment_user_xp`. `applyAchievementXP` uses the RPC too.
- **Daily Scroll no longer stops mid-word.** The reply limit was 256 tokens, too low for Hebrew (13 of 24 saved scrolls had no closing punctuation). Now 1024, and a reply that still hits the limit is not saved.
- **One AI model constant**, `src/lib/ai/model.ts`.
- **End-to-end tests** in `e2e/`: production build + PostgREST + Postgres, with Clerk replaced by a cookie stand-in. They cover quiz, boss, review and rune completion, and one full quiz at phone size in Chromium.
- **CI** runs types, lint, unit tests, build, security audit and the end-to-end tests. `react-hooks/set-state-in-effect` is a warning until the four quiz engines are merged.
- **Live database drift:** the live project has `user_talents`, `users.talent_points_unspent` and `users.last_respec_at`, which no migration creates and no code uses. The generated types leave them out.

---

## What shipped in May 2026

Each subsection here is a contained feature with its own files + migration. If you're picking up work and one of these is being touched, read the matching subsection first.

### Per-episode upload pipeline (replaces "upload the whole textbook")

The old flow uploaded one giant PDF as the course. That broke for 300+ page textbooks (Claude context, page-numbering, slow extraction). The new flow:

1. User creates an **empty course** via `EmptyCourseForm` (`mode: "empty"` on `POST /api/courses`) — just a name, subject, output language.
2. User uploads **one PDF per episode/chapter** via `EpisodeUploadForm` (max 3 PDFs per episode, ≤100 pages each works best). `POST /api/courses/[id]/episodes` accepts multipart, stores PDFs in `course-files` bucket, creates an `episodes` row with `status='processing'`, fires `processEpisodeAsync()` background work.
3. `EpisodeProcessingPoller` (client) re-`router.refresh()`es every 4s while any episode is processing (5-min safety cap), so the UI flips to "ready" without a manual reload.
4. `extractEpisodeStructure()` in `src/lib/ai/extract-episode.ts` calls Claude with native document content blocks, schema-enforced via tool use (`save_episode_structure`), inserts topics, wires prerequisites, sets `status='ready'`.

Critical extraction rules baked into the prompt (don't relax these without thinking):
- **Topic titles MUST start with the section number** (e.g. `1.1 Finite Automata`, `1.3 ביטויים רגולריים`). The course map relies on this for ordering hints.
- **Page ranges use 1-based PDF physical page indices**, NOT textbook printed page numbers. The Sipser bug — Claude reading "Page 63" from a footer and storing 63 in a 52-page PDF — was fixed by passing `primaryFilePageCount` into the prompt, including a worked example, and post-processing clamp.

Files:
- `src/components/course/EmptyCourseForm.tsx`, `src/components/course/EpisodeUploadForm.tsx`, `src/components/course/EpisodeProcessingPoller.tsx`
- `src/app/dashboard/courses/new/page.tsx` (tabbed: "Empty course" recommended vs "From single PDF" legacy)
- `src/app/api/courses/route.ts` (`mode: "empty"` fast path)
- `src/app/api/courses/[id]/episodes/route.ts` (multipart POST + background processing)
- `src/lib/ai/extract-episode.ts` (tool use, streaming, page-range rules)

### Exam date countdown + study plan

The user sets an exam date per course on the course detail page. A dashboard widget then renders a countdown + auto-generated daily study plan.

- `supabase/migrations/013_exam_dates.sql` adds `exam_date DATE` + `exam_label TEXT` on `courses`.
- `PATCH /api/courses/[id]/exam-date` — validates `YYYY-MM-DD` + 64-char label cap.
- `src/lib/study-plan.ts` — pure functions, `generateStudyPlan()` returns `{ daysUntilExam, urgency, actions[] }` where `urgency ∈ 'calm' | 'steady' | 'crunch' | 'final-push' | 'exam-day' | 'past'`. Picks topics with lowest mastery (< `MASTERY_TARGET = 3`), clamped 1–4 per day.
- `src/components/course/ExamDateButton.tsx` — the picker in the course header. **Use `"en-US"` locale explicitly** when formatting the displayed date — defaulting to `undefined` caused a hydration mismatch (server defaulted to en-GB).
- `src/components/dashboard/ExamCountdownCard.tsx` — the dashboard widget; uses BookOpen / Sparkles / Swords icons per action type.

### Image answer uploads (Claude vision)

Students can attach a hand-drawn diagram (automata, derivations, set-builder, proofs) to any **open-answer** question. Claude vision grades the image alongside the typed text. Lives across all four engines.

- `supabase/migrations/015_answer_images.sql` — adds `image_url TEXT` to `quiz_answers`, `exam_answers`, `review_answers`, `boss_fight_answers`.
- `src/lib/answer-image.ts` — 5MB max, jpeg/png/webp only. `uploadAnswerImage()` stores under `answers/<userId>/<sessionId>/<questionId>-<ts>.<ext>` in `course-files` bucket. Returns `{ storagePath, mediaType, buffer }`. `buildClaudeImageBlock()` builds the vision content block.
- `src/components/quiz/AnswerImagePicker.tsx` — the shared picker (drop / select / preview / remove). RTL-aware. Used by `QuizEngine`, `ExamEngine`, `BossFightEngine`, `ReviewEngine`.
- Graders updated: `src/lib/ai/grade-answer.ts` and `src/lib/ai/grade-exam-answer.ts` both accept optional `studentImage: { mediaType, base64 } | null`. When present, the image block is prepended to `userContent` and the prompt acknowledges "grade based on BOTH the typed text AND the image together."
- All four answer routes (`/api/quiz/answers`, `/api/exams/[id]/answer`, `/api/review/[sessionId]/answer`, `/api/boss-fight/[sessionId]/answer`) now negotiate `application/json` **or** `multipart/form-data` based on `Content-Type` header. Image-bearing submissions go multipart. MCQ stays JSON.

### Scroll of Wisdom (daily insight)

First dashboard visit of the day unfurls a full-screen scroll with one AI-generated insight from a random ready-course topic. One tap dismisses.

- `supabase/migrations/008_daily_scrolls.sql` — `daily_scrolls(user_id, scroll_date UNIQUE)`.
- `src/lib/ai/generate-scroll.ts` — single-turn Claude call, ~256 tokens, returns plain text (2–3 sentences, counterintuitive / surprising).
- `src/app/api/scroll/today/route.ts` — GET (fetch-or-generate today's scroll), POST (dismiss).
- `src/components/scroll/ScrollOfWisdom.tsx` — client overlay. **localStorage gate** key `sq:scroll-YYYY-MM-DD` so it only fires once per day per browser. Animation pattern mirrors `LevelUpOverlay` (spring, damping 16, stiffness 180, transform-origin top). Mounted in `src/app/dashboard/layout.tsx`.
- Z-index: scroll `z-[130]`, level-up `z-[150]`, achievement `z-[160]` — preserve this stacking order.

### Mistake Grimoire (failed-question collection)

Every question the user has failed 2+ times across quiz sessions becomes a "demon" in the gothic-styled grimoire. "Slay All Demons" creates a targeted review session.

- `supabase/migrations/009_grimoire.sql` — adds `review_sessions.source TEXT DEFAULT 'review'` and `review_sessions.pinned_question_ids JSONB`.
- `GET /api/grimoire` — groups quiz_answers in JS (not SQL — avoids gnarly Supabase joins) to count failures per question_id, joins question details, marks "settled" if latest score ≥ 0.8.
- `POST /api/grimoire/session` — picks up to 10 unsettled demons, creates `review_sessions` row with `source='grimoire'` and `pinned_question_ids: [...]`.
- `src/app/dashboard/grimoire/page.tsx`, `src/app/dashboard/grimoire/session/[sessionId]/page.tsx`
- `src/components/dashboard/GrimoireWidget.tsx` — dashboard card with `glow-purple` when count > 0.

### Feynman Mode (teach-back chat)

When the user fails a quiz below 60%, `SessionDebrief` offers "Teach It Back 🎓". They open a chat with Claude playing a curious peer who NEVER gives answers — only asks "why?", "what if?", "give me an example?". After 3+ exchanges, user can request evaluation.

- `supabase/migrations/010_feynman_sessions.sql` — `feynman_sessions(messages JSONB, status TEXT CHECK IN ('active','passed','abandoned'), evaluation_score NUMERIC(4,3), xp_earned INTEGER)`. Includes the "the_professor" achievement (pass 5 Feynman sessions).
- `src/lib/ai/feynman-tutor.ts` — TWO Claude functions. `getFeynmanReply()` is **multi-turn** (alternating user/assistant messages); `evaluateFeynmanSession()` is single-turn JSON. **First and only multi-turn Claude code in this codebase** — handle the `messages` array carefully (no system role inside, system goes in `system` param).
- API: `POST /api/feynman/sessions` (create + opening message), `POST /api/feynman/sessions/[sessionId]/message` (turn), `POST /api/feynman/sessions/[sessionId]/evaluate` (score + XP). XP: pass = 60 XP, fail = 15 XP consolation. Topic must have `mastery_level` updated by upstream review logic, not here.
- `src/components/feynman/FeynmanSession.tsx` — chat UI client component. Bot avatar 🎓, user messages right-aligned indigo-900. Typing indicator (3-dot bounce). "Am I ready? →" button surfaces only when `turnCount >= 3`.

### Course / Episode delete (just landed — 2026-05-20)

Bifurcated risk levels because a course represents weeks of progress, an episode only one chapter.

- **Course delete** — `DELETE /api/courses/[id]` (ownership check via combined WHERE on `user_id` + `id`; FK CASCADE handles all children). UI is `src/components/course/DeleteCourseDialog.tsx` — GitHub-style **type-to-confirm**: user must type the course name (case-insensitive, trimmed). Stats panel quantifies episodes / topics / completed sessions. Lives in a quiet "Danger zone" at the bottom of the course hero card.
- **Episode delete** — `DELETE /api/episodes/[id]` (ownership via `courses!inner(user_id)` join, recomputes `course.episode_count` + `course.topic_count` after cascade). UI is `src/components/course/DeleteEpisodeButton.tsx` — small trash icon in each episode header inside `CourseMap`. Light confirm (no type-to-confirm).
- **CourseMap header split**: HTML disallows `<button>` inside `<button>`, so the episode header was split into a left clickable region (collapse toggle) + a right region containing `DeleteEpisodeButton` + chevron. The trash button uses `stopPropagation()` so opening the dialog doesn't toggle collapse.
- **Storage caveat**: PDF files in the `course-files` bucket are NOT removed by cascade (FK CASCADE only covers DB rows). Logged as a known TODO above.

### Course Map redesign + Study Report + Topic Mastery Panel (2026-05-23)

Three back-to-back commits on `course-redesign` → fast-forward-merged to `main` (rollback anchor: tag `pre-course-redesign` → `aa1dfe0`).

**Course Map redesign (commit `eaa09ef`)**
- Episode cards swap `rpg-card` for `pixel-border` + 4 status-colored pixel-nail corners. Border + nails flip indigo → emerald together when an episode hits 100%.
- Boss tile gets `py-5` height, a `.boss-arena-glow` ambient pulse behind it (red while pending via `--pending` variant, amber after victory via `--defeated`), a `pixel-scanlines` overlay, and the locked copy now reads "**BOSS DORMANT** — Master every topic above to summon the boss" instead of the flat "Complete all topics to unlock".
- New `src/components/course/EpisodeBreadcrumb.tsx` — IntersectionObserver picks the topmost intersecting `#episode-card-{id}` and renders a chapter chip (`CH NN — Title · M/T · P%`) under the dashboard nav while you scroll inside an episode. **Critical pattern**: rendered with `position: fixed` (NOT `position: sticky` in flow) — the sticky version caused a layout-shift feedback loop that visibly wobbled the page on scroll. Outer wrapper handles positioning; `.episode-breadcrumb` is just chrome.
- 404 fix: `/dashboard/courses` doesn't exist as an index — courses live at `/dashboard`. Two broken links repointed (`/dashboard/review/page.tsx` empty-state "Browse Courses" CTA + `TodaysMission.tsx` fallback `nextQuestHref`).
- Tried topic-to-topic connector lines (status-colored, with a one-shot localStorage-gated wipe animation on first mastery crossing) but pulled them — read poorly at small sizes and the mastery-ring tier already telegraphs progress. The connector CSS utilities (`.connector-*`, `@keyframes connector-wipe`) are NOT in globals.css anymore. Don't add them back without a fresh design pass.

**Weekly Study Report (commit `c1e4195`)**
- `src/components/course/CourseStudyReport.tsx` is a server component that sits above the Exam Prep tile on the course detail page.
- Aggregates last-7-days activity scoped to *this course* in parallel: `quiz_sessions` filtered by topic_id, `boss_fight_sessions` filtered by episode_id, `review_sessions` filtered in JS (topic_ids is JSONB, no `.in()`).
- 4 stat tiles: Attempted / Accuracy / Topics / Days to Exam. Accuracy and exam-days tiles are color-coded by threshold (red/amber/emerald). Widget chrome itself flips amber when the exam is within 14 days.
- "Needs Attention" section lists the bottom 3 topics by mastery, only when any are below Adept tier.
- Renders null when there's no recent activity AND no exam date is set — keeps a brand-new course page clean.

**Per-Topic Mastery Panel (commit `e961c95`)**
- `src/components/course/TopicMasteryPanel.tsx` replaces the hardcoded last-3 "Recent Sessions" block on the topic detail page (`/dashboard/courses/[id]/topics/[topicId]`).
- 4 activity tiles: Questions / Accuracy / Minutes / Sessions. Minutes computed from `completed_at - started_at` with a **per-session cap of 1 hour** so an AFK browser tab doesn't inflate the total.
- Inline-SVG **score trajectory sparkline** — last 10 completed sessions, oldest → newest, with a dashed 50% baseline and a trend chip (RISING / DIPPING / STEADY) that only renders once 3+ sessions exist. Stroke color flips by latest score (red/amber/emerald). No charting library — pure SVG `<polyline>` + `<path>`.
- **Stumbles heatmap** — top 8 questions failed 2+ times in this topic. Native `<details>` elements provide collapse without any client JS. Failure threshold: `ai_score < 0.5`.
- **Quest Log** — up to 10 most-recent sessions: date · score · correct/total · duration · XP. Each row links through to its review page.
- Dropped the page's standalone last-3 `quiz_sessions` query — the panel already fetches a wider window, one less round-trip.

### Hebrew RTL + output-language signal

- `supabase/migrations/012_course_output_language.sql` — `courses.output_language TEXT` override so the user can pin a course to a specific AI output language even if the source PDF mixes scripts.
- Course detail page direction check (`src/app/dashboard/courses/[id]/page.tsx`) now uses **three signals in priority order**: `course.output_language === "he"` → RTL chars in `course.title` → RTL chars in `course.theme_name`. The first two alone were insufficient because an English course title can have all-Hebrew content.
- `MarkdownContent` keeps code blocks force-LTR; prose inherits parent `dir`. Textareas across all engines use `dir="auto"` so user input gets auto-detected.

### Loremaster coach persona + Grimoire LaTeX fix + Profile grouping + nav centering (2026-05-23 continued)

After the Course Map / Study Report / Topic Mastery work landed earlier the same day, four follow-on commits shipped to `main` (commits `ac31f2c`, `4ec2f70`, `374a188`, merged via `ba144b7`). Each is small and self-contained.

**Loremaster coach persona (commit `60f4616`)**
- Single shared persona at `src/lib/ai/coach-persona.ts` exports `COACH_PERSONA_SYSTEM` (~250 token system prompt) and a `withCoachPersona(taskPrompt)` helper.
- Wired as the `system:` parameter on every Claude call that "speaks AT the user as a guide": `grade-answer.ts`, `grade-exam-answer.ts` (both calls — per-answer grade + end-of-exam debrief), `generate-scroll.ts`, `session-debrief.ts`.
- **Intentionally exempt**: `feynman-tutor.ts` (Socratic peer by design — persona would break the teach-back), all `extract-*.ts` and `generate-questions*.ts` (purely mechanical, no voice needed).
- Voice rules locked in the persona: vocabulary mappings (`trial`/`stumble`/`ascend`), tone calibration per context (full marks vs partial vs wrong vs daily wisdom vs debrief), hard rules (stay in voice but never derail the task — JSON/tool-use schemas always respected). Hebrew works naturally — persona tells the model to match the student's language.
- Cost: ~250 tokens prepended per call. Roughly $0.05-0.20/day at Max's volume.
- Probe-tested on 4 surfaces (English Scroll, Hebrew Scroll, partial-credit grader, mixed-score debrief) before shipping — voice landed consistently, accuracy/structure unchanged.

**Grimoire demon-list LaTeX fix (commit `ac31f2c`)**
- `DemonCard` in `src/app/dashboard/grimoire/page.tsx` was rendering `{demon.content}` as plain text — so questions with `$M$`, `\Sigma`, `\delta` showed dollar signs and backslashes verbatim. The Slay-All-Demons session view was unaffected because it uses `ReviewEngine` (already routes through MarkdownContent/MarkdownInline).
- Swapped to `MarkdownInline` (inline-safe — remaps block elements to span so it nests inside `<p>` without invalid HTML, while still running remark-math + rehype-katex). Added `dir="auto"` on the wrapping `<p>` for Hebrew right-alignment.
- **Pattern to remember**: any list / preview surface that renders AI-generated question text needs `MarkdownInline` (inline) or `MarkdownContent` (block). Don't render `{question.content}` as plain text — assume LaTeX.

**Profile achievement grouping + 6 tier-2 unlocks (commit `4ec2f70`)**
- Profile page was rendering all 24 achievements as a flat trophy/chest grid; the locked half made the page very long.
- New taxonomy file `src/lib/achievement-categories.ts` is the single source of truth: `AchievementCategory` union, `CATEGORY_ORDER`, `CATEGORY_META` (label + lucide iconName + accent color), `SLUG_TO_CATEGORY` map, and a `groupByCategory()` helper. Adding/re-categorizing an achievement = one constant edit. Unknown slugs fall through to `quests`.
- Profile locked section now renders 7 collapsible `<details>` blocks (Mastery / Streaks / Combat / Quests / Wisdom / Magic / Teaching), each with its own accent color (amber / orange / red / indigo / cyan / purple / emerald). Earned grid stays always-visible — that's the celebration.
- **Migration 016** (`016_more_achievements.sql`) adds 6 tier-2 achievements that all reuse existing `condition_type` values, so the server-side achievement checker awards them automatically with zero code change: `sage` (master_topics:15), `iron_legend` (streak_days:60), `iron_discipline` (review_days:60), `centenarian` (quiz_sessions_completed:100), `apex_predator` (boss_fights_completed:15), `twilight_reader` (scrolls_dismissed:30).
- **Trophy/Chest cards bumped from `line-clamp-1` → `line-clamp-2`** in the same commit — longer descriptions like "Proved your understanding by teaching a concept 5 times and passing" were being clipped mid-sentence. Two lines fits every description in the codebase without breaking grid alignment.

**DashboardNav centering (commit `374a188`)**
- Dashboard / Profile nav links were nested inside the left flex group next to the logo, so `justify-between` left them clustered on the left side of the bar.
- Pulled the nav out as a direct sibling of the logo and HUD-chip groups, positioned `absolute left-1/2 -translate-x-1/2` against the now-`relative` bar so the links sit at the true visual midpoint regardless of how the right-side chip cluster grows.
- Mobile unchanged — `hidden md:flex` keeps the absolute nav off small screens; existing mobile menu handles those.

### First-run onboarding + episode-processing feedback + failed-episode surface (2026-05-24)

Three shipments today, all in service of "intuitive + fun + smart + no bugs."

**First-run onboarding** (migration 017 + 2 components + dashboard page wiring)
- New users have always landed on a single dead "The map is blank…" card with no context. Two new layers fix this:
  - `src/components/dashboard/WelcomeModal.tsx` — client component, mounted only when `users.onboarding_completed_at IS NULL`. 3-slide pixel-arcade carousel (Welcome → How it works → Begin your quest). Keyboard nav (`→` / `Enter` advance, `←` back, `Esc` skip). Dot pagination clickable. Final slide swaps to amber "ENTER THE REALM" — the celebration moment. `useReducedMotion` guard. Closes by POSTing `/api/users/complete-onboarding` (non-fatal if it fails — closes locally anyway).
  - `src/components/dashboard/EmptyDashboardHero.tsx` — server component, persistent whenever `courses.length === 0`. Replaces the ENTIRE dashboard widget stack (DashboardHeroCard / TodaysMission / ExamCountdownCard / GrimoireWidget / QuestBoard / Your Realm) with one indigo pixel-bordered hero: headline + 3-up step grid (`01 UPLOAD` → `02 AI EXTRACTS` → `03 QUEST ON`) + amber upload CTA + one-line PDF tip.
- **Critical wiring** in `dashboard/page.tsx`: when `courses.length === 0`, the function early-returns to `<EmptyDashboardHero/>` *only* (no point rendering widgets at zero data). When > 0, regular dashboard. WelcomeModal is a separate concern from the empty hero — a returning user who deleted all their courses still sees the empty hero but never the modal again.
- The dead "The map is blank…" branch inside "Your Realm" was removed since it's unreachable (page now early-returns).

**Episode-processing feedback** (new banner + enhanced poller)
- Root cause being fixed: when an episode is uploaded, it appears in CourseMap with `status: "processing"` but `topics: []` — so the card renders empty with no spinner, looking broken. When extraction finishes, no celebration.
- `src/components/course/ProcessingEpisodesBanner.tsx` — amber pixel-bordered banner above CourseMap, one row per in-flight episode with a **live elapsed-time counter** that ticks every second starting at the actual elapsed time from `created_at` (so a mid-process refresh shows the real wait). Subtle color shift past 120s — "this is normal-ish, not panic-worthy." `aria-live="polite" aria-busy="true"`. Renders null when nothing's in flight.
- `src/components/course/EpisodeProcessingPoller.tsx` — was just a `router.refresh()` ticker. Now takes the full episode list (id + title + status), tracks previous statuses in `useRef<Map>`, and on each render diffs current vs previous. Transitions `processing → ready` fire `toast.success("X is ready — your topics await.", { icon: "⚔" })`; `processing → error` fire a sharp error toast pointing the user to the FailedEpisodesBanner. First render is the silent baseline (no toast on initial load).
- `dashboard/courses/[id]/page.tsx`: processing episodes are filtered OUT of CourseMap entirely (they own the banner above instead) — solves the broken-empty-card visual.

**Failed-episode surface** (migration 018 + classifier + banner)
- 413 (Anthropic "request too large") was hitting users on big PDFs. The catch handler was correctly setting `status: "error"` but the UI rendered the failed episode identically to a ready one with 0 topics + a phantom boss tile.
- `src/lib/episode-error.ts` — `classifyEpisodeError(err)` returns `{ code, userMessage }`. Codes: `PDF_TOO_LARGE` (413), `RATE_LIMITED` (429), `AUTH_ERROR` (401), `NO_TEXT` (scanned PDF), `ZERO_QUESTIONS` (AI found no topics), `TIMEOUT` (Vercel function), `UNKNOWN` (fallback). Each `userMessage` is one short actionable sentence — no "Sorry" or "Please" (Loremaster doesn't grovel). New error modes get a new block here; don't sprinkle classifiers around.
- `api/courses/[id]/episodes/route.ts` catch handler now calls the classifier and writes `userMessage` to `episodes.error_message` alongside `status: "error"`. User's original title is preserved so re-upload is easier.
- `src/components/course/FailedEpisodesBanner.tsx` — red pixel-bordered banner above CourseMap. Per-episode row shows title + the classified message + a delete button (uses existing `DeleteEpisodeButton variant="label"`). Persistent until the user deletes. Renders null when none failed.
- Course page filters error episodes OUT of CourseMap too — same reason as processing. CourseMap now only ever renders `status === "ready"` episodes.

**Three patterns to remember for next time:**
1. **Empty arrays from background jobs render as broken cards.** Whenever a model owns child rows that get filled in asynchronously, the parent UI needs a "we're working on it" view + a "we failed, here's why" view, not just hopeful rendering of the empty list.
2. **Diff-based toasts beat polling alarms.** `EpisodeProcessingPoller` pattern (track prev statuses, diff on render, fire toast on transition) is the right shape for any "background job finished" notification. Reuse it.
3. **Persist user-facing error messages in the DB.** Don't try to recompute them on each render from a status enum — by the time the user sees it, the original error object is gone. Catch handler → classifier → column.

### Grader/scroll/debrief failure UX + question regeneration + Smart NBA + paired urgency row + level tier progression (2026-05-24 continued)

A long second half of 2026-05-24 — five separate features merged on top of the morning's onboarding/processing work. Each has its own branch + commit lineage, deliberately tight.

**Grader/scroll/debrief failure UX (commit `2f8afe3`)**
- `src/lib/ai-error.ts` — `classifyAiError(err)` returns `{ code, userMessage, retryable }`. Codes: `RATE_LIMITED` (429), `OVERLOADED` (529), `BUDGET_CAP`, `AUTH_ERROR` (401), `TIMEOUT` (504), `NETWORK` (fetch threw), `UNKNOWN`. Loremaster voice. Companion helper `readClassifiedErrorFromResponse(res)` for client engines.
- `src/lib/answer-draft.ts` — localStorage helpers: `saveDraft/loadDraft/clearDraft/clearSessionDrafts`. Key namespace `sq:answer-draft:<sessionId>:<questionId>`. SSR-safe `typeof window` guard. Auto-prunes entries > 30 days on every save so the bucket stays bounded.
- Four answer routes (`/api/quiz/answers`, `/api/exams/[id]/answer`, `/api/review/[sessionId]/answer`, `/api/boss-fight/[sessionId]/answer`) wrap grading in try/catch and return `{ error: ClassifiedAiError }` with HTTP 502 on upstream failure.
- Four client engines (Quiz/Exam/Boss/Review) debounce-save drafts on open-answer keystroke (~600ms), restore on mount with "Restored your saved answer." toast, clear on successful grade, clear all session drafts on completion. Failed submits surface the classified `userMessage` with the draft intact.
- Scroll path already nullable; debrief route returns `debrief: null` on failure and the SessionDebrief component already guards `{debrief && (…)}` — no work needed there.
- **Verified end-to-end via Playwright** on the live dashboard: NETWORK throw, server 502 with classified body, draft survives hard refresh, real Claude retry clears draft.

**Question regeneration (commits `7320216` + `0721c42`) — migration 019**
- Soft-replace pattern: when the user regenerates an ambiguous/hallucinated question, the old row stays in the DB (preserves historical `quiz_answers` integrity) and gets `replaced_by_id` + `replaced_at` stamped. The new row inherits the old row's `created_at` so the new question slots into the same chronological position when the page reloads. Migration 019 adds the two columns + a partial index on `(topic_id, created_at) WHERE replaced_at IS NULL`.
- `src/lib/ai/regenerate-question.ts` — single-question Claude tool-use generator. Same prompt vocabulary as `generate-questions.ts` (LaTeX rules, language rule, Loremaster persona). Prompt acknowledges "previous question rejected — produce a meaningfully different question on the same concept." `max_tokens: 8192` + streaming (`client.messages.stream() + finalMessage()`) — the initial 2048 cap truncated Hebrew + LaTeX outputs (commit `0721c42` fixed this — Hebrew is multi-byte, every `\Sigma` is several tokens). Always log `stop_reason` + `output_tokens` for debugging.
- `POST /api/questions/[questionId]/regenerate` — ownership chain check via topic → episode → course → user. Inserts new row with `created_at = old.created_at`. Marks old replaced. `classifyAiError()` on upstream failure → returns 502 with classified body.
- `src/components/quiz/RegenerateQuestionButton.tsx` — shared client button, two variants (`inline` for in-quiz, `label` for Stumbles). Two-step confirm pattern (first tap = "Tap again to confirm" for 4s, second tap = fire). Classified error toast via the helper from the failure-UX commit.
- `src/components/course/StumbleRegenerateButton.tsx` — thin server-component wrapper that `router.refresh()`es on success so the stumble disappears from the heatmap.
- All reader paths now filter `.is("replaced_at", null).order("created_at", { ascending: true })`: quiz session page, review/start, topic questions GET, grimoire, TopicMasteryPanel stumbles inline-join.
- Mid-session UX: QuizEngine + ReviewEngine hold questions in **local state** (init from prop) so the regenerate handler can swap a question in place without remounting the engine. The Map of per-question state has the old key deleted + new key added with fresh state. Localstorage draft for old id cleared.
- Out of scope for v1: boss-fight questions (different `boss_fight_questions` table) + exam questions (extracted from real PDFs, not AI).

**Smart Next Best Action widget + paired urgency row + MCQ bidi fix (commits `30b18b4`, `75bee3e`, `7e7df45`, `c0f2194`)**
- `src/lib/next-best-action.ts` — pure decision function `pickNextBestActions(input): NextBestAction[]`. Walks a priority list (S exam crunch ≤7d / S streak save after 6pm / A boss ready / A review storm ≥5 / A demon pile ≥5 / A review due 1-4 / B today's quest) and returns ALL qualifying actions sorted highest-priority first. Zero new DB queries — reuses the dashboard's already-fetched `studyPlans` + `reviewQueue` + `grimoireCount` + `recommendations` + `streak` + `lastStudyDate`.
- `src/components/dashboard/NextBestActionCard.tsx` — client widget (state for cycle index). Tier-colored chrome (red S, amber A, indigo B), Lucide icon, headline + context + amber pixel CTA + "Show next →" link that walks the priority list ("Back to first" when at end). Hides cleanly when actions is empty.
- Locked behaviors from this round: cycle does not dismiss — picks the next item in the priority list (Max's pick). Streak-save trigger fires only after 18:00 local. Exam-crunch threshold = 7 days (was 3 in initial draft).
- **MCQ option bidi fix (commit `75bee3e`)** — discovered while reviewing the cycle widget. When an MCQ option's body started with a Latin acronym (e.g. "C. NFA יכול…"), the Unicode bidirectional algorithm grouped the "C. " prefix and the "NFA" acronym into one LTR run and rendered them with no separator: "C.NFA יכול…". Fix: convert the button to `flex items-center gap-3 rtl:flex-row-reverse` with the letter prefix in its own styled `w-7 h-7 rounded-lg` tile (matched the pattern ExamEngine + BossFightEngine were already using). Touched QuizEngine + ReviewEngine; the other two were already correct.
- **Paired Exam Countdown + NBA in 2-col row (commit `7e7df45`)** — both surfaces answer "what's pressing right now?" from different angles (countdown = timeline context, NBA = single best move). Paired in `grid md:grid-cols-2 gap-4 items-stretch` so they read as one band above the rest of the widgets. ExamCountdownCard gained a `compact` prop that hides the "Today's plan" action list when paired (would duplicate NBA's CTA).
- **Exam Countdown cycle + height-matched paired row (commit `c0f2194`)** — multi-exam future-proofed: ExamCountdownCard became a `"use client"` component taking `plans: StudyPlan[]` and cycling through them with the SAME "Show next →" vocabulary as NBA. With one exam set the cycle button hides. Both cards stretch to matched height via `flex flex-col h-full` + `items-stretch` on the grid + `mt-auto` on each card's CTA / cycle row, so footers align even when content lengths differ.

**Level tier progression (commits `9fbb24d`, `a5ec500`, `a512e6d`, `e0d0940`, `bb141d4`)**
- 6 distinct tier looks tied to `LEVEL_TIERS` from `lib/xp.ts` (Novice 1-4 / Apprentice 5-9 / Adept 10-19 / Expert 20-34 / Master 35-49 / Sage 50+). Each tier shifts FOUR axes: accent color, frame chrome decoration, glow style, and numeral color.
- `src/lib/level-tier.ts` — pure helper. `getLevelTierVisuals(level)` returns `{ tier, tierTitle, tierMin, tierMax, subTierProgress, saturationOffset, glowAlpha, decoration, glow, tierClass }`. Open-ended tier (Sage) uses `OPEN_TIER_VIRTUAL_SPAN = 50` levels for the drift calculation so `subTierProgress` is meaningful. `isTierUp(prev, new)` detects rank crossings. `getTierNavChipColors(tier)` returns chip palette tokens for the small nav HUD chip so it tracks the same identity as the hero frame.
- **Within-tier drift** is two channels — HSL saturation rises by up to +25% across the tier range, outer glow alpha rises 0.55 → 0.85. Both deterministic linear ramps from `subTierProgress = (level - tier.min) / (tier.max - tier.min)`. Set inline by `TierLevelFrame` as `--tier-saturation` + `--tier-glow-alpha` CSS custom properties.
- `src/components/gamification/TierLevelFrame.tsx` — drop-in tier-aware replacement for bare `.hud-level-frame` markup. Layers the right decoration spans (sparks/laurels/crown/flames/rune ring) based on the tier's `decoration` kind, applies the glow class (`tier-glow-pulse/halo/breathe/breathe-strong/ring`), Sage swaps numeral to `.text-gradient-epic`. Used by `DashboardHeroCard`, `ProfileHeroCard`, `LandingHeroVisual`, `LevelUpOverlay`.
- `src/components/effects/LevelUpOverlay.tsx` — rank-up variant. `isTierUp(prev, new)` → swap "LEVEL UP!" → "RANK UP!", render the NEW tier's `TierLevelFrame` (the new chrome IS the reveal), flash a radial burst tinted to the new tier accent (~600ms), show the new tier title in 2xl pixel font. Regular level-ups inside the same tier keep the existing smaller animation.
- DashboardNav HUD chip now uses `getTierNavChipColors(tier)` so the always-visible level reminder tracks the hero frame's tier identity (previously pinned to indigo).
- **`src/components/dashboard/TierPreviewGrid.tsx` — dev-only preview grid, query-param gated** at `/dashboard?tierPreview=1`. Renders all 6 tiers at 16 representative sub-levels with drift math printed under each. Keep it — fast inspection surface for tier changes.
- Storybook stories at `src/components/gamification/TierLevelFrame.stories.tsx` (6 per-tier stories + FullProgression + ApprenticeDrift). Storybook itself is installed via `@storybook/addon-mcp` but Max didn't love it as the inspection surface — the dashboard preview grid is preferred.
- **CSS adoption from Stitch v2** (commits `e0d0940` + `bb141d4`) — Google Stitch generated a "Rank Progression" mockup whose bolder color-first interpretation we adopted. Expert went from yellow → ORANGE (vivid against dark, reads as "earned amber with heat"). Sage gained a PINK bridge color: gradient is amber → pink → violet (not amber → violet). Sage's frame border uses `border-image: linear-gradient(to bottom right, #f59e0b, #ec4899, #8b5cf6) 1` so the gradient flows around the perimeter itself (requires `border-color: transparent` to anchor). Sage's halo is a custom dual-color `tier-glow-sage` keyframe breathing pink + amber together. Master + Sage scanlines now drift vertically (`tier-scanlines-scroll` 4s linear, `background-position 0 → 6px` matches the 3px line spacing so the loop reads continuous).
- **CRITICAL DEBUGGING NOTE** — during the Stitch adaptation we hit a "tier CSS not served" issue. Clearing `.next/cache` was NOT enough — Turbopack stores compiled output in other `.next` subfolders. **Full fix: `rm -rf .next` then restart `npm run dev`.** Then hard-refresh the browser (Ctrl+Shift+R) so it re-fetches the stylesheet. Add this to the "don't backslide" list.
- Rollback tag `pre-stitch-adaptation` at commit `a512e6d` is still on origin (kept around in case the bolder palette ever regresses).

### Code-review correctness sweep — 12-fix cluster (2026-05-24 evening)

After the Tier-1 feature sprint, ran the bundled `/code-review` skill at extra-high effort (5 finder agents × 8 candidates → 1-vote verify → sweep) against the day's diff. Surfaced 15 ranked findings. 12 were verified bugs / soundness issues and all shipped atomically on `code-review-cluster-1` → fast-forward merged to main (commits `771f185` → `0abd30e`) → branch deleted. 3 findings were nit-level and deferred.

**Soft-replace integrity (Fixes #1, #3, #4, #5, #7)** — the regenerate flow's "don't lose history" invariant was leaking in 5 places:
- `POST /api/topics/[topicId]/questions?regenerate=1` (the bulk-regen entrypoint for a whole topic) was hard-DELETEing questions before insert — CASCADE then wiped every quiz_answer the user had ever made against that topic. Now stamps `replaced_at` instead, matching the per-question regenerate route's soft-replace pattern.
- Five reader paths added `.is("replaced_at", null)` filters: `getGrimoireCount` (dashboard demon-pile widget), `POST /api/quiz/sessions` (question count when sizing a session), `POST /api/grimoire/session` (pinned hydration), `dashboard/grimoire/session/[sessionId]/page.tsx` (session reader). Without these, ghost rows of retired questions were leaking into the demon count + session sizing.
- Quiz + review answer routes now return `409 QUESTION_RETIRED` when `question.replaced_at` is non-null — user gets *"This question was just regenerated. Refresh the page to load the new version — your typed answer is saved."* instead of a generic 502. Boss + exam don't need this — their questions live in separate tables (`boss_fight_questions` / `exam_questions`) that don't carry `replaced_at`.

**Image-only open answer (Fix #2)** — Submit button predicate across `QuizEngine`, `ReviewEngine`, `BossFightEngine` was `disabled = openAnswer.trim().length < 5`. A student who only attached a diagram (e.g., an automata transition graph) couldn't submit. Predicate now: `disabled = curState.openAnswer.trim().length < 5 && !curState.openAnswerImage` — either typed text OR an attached image unlocks Submit.

**Classified error rigor (Fixes #8, #9, #10)**:
- `classifyAiError()` switched from `String(err).includes("429")` to a word-boundary regex `(^|[^0-9])CODE([^0-9]|$)` so log lines like `ENOENT 4291` or `request id 504X` don't mis-bucket. Also reads `err.status` off SDK error objects directly when available (the SDK exposes a real HTTP status, no need to scrape the message).
- New `classifiedErrorBody(code, userMessage, retryable?)` helper exports the standard envelope `{ error: { code, userMessage, retryable } }`. Auth/404 responses across all 4 answer routes now wrap in this envelope so `readClassifiedErrorFromResponse(res)` decodes them client-side. Previous bare `{ error: "Unauthorized" }` strings surfaced as a useless "Something went wrong" toast.
- Regenerate route's try/catch was previously wrapping the WHOLE handler in `classifyAiError` — so a DB / RLS / ownership error surfaced as *"AI is overloaded, retry"* on something that would fail deterministically every time. Now: pre-AI checks return classified errors directly (AUTH_ERROR / UNKNOWN 404 / QUESTION_RETIRED 409), AI call has its own narrow try/catch with `classifyAiError`, post-AI persistence errors return `UNKNOWN 500` (DB issue, NOT AI). Rollback DELETE result is logged when it ALSO fails — leaves a footprint to detect the rare double-live-question state.

**Timezone-aware streak-save (Fixes #6, #13)** — server-side `pickNextBestActions` was checking `now.getHours() >= 18`, but the server runs on Vercel UTC. A UTC-late-evening tick is a totally different time-of-day per user timezone, so the streak-save NBA was firing at the wrong local times. New pattern:
- New `ClientGate` union type in `lib/next-best-action.ts`. Server only verifies user-data preconditions (`streak >= N`, `!studiedToday`) and ships a `ClientGate` describing the deferred checks (hour threshold + `lastStudyDate` string).
- `NextBestActionCard` adds `evaluateClientGate()` against the browser's actual local clock. Local-yesterday is computed via `new Date(year, month, date-1)` then formatted manually — NOT via `toISOString()`, which would shift back to UTC and break the comparison.
- A 60s timer re-renders the card so a streak-save action that should appear at exactly 18:00 doesn't wait for the next user interaction.
- Cycle counter (`safeIndex + 1 / N`) now references `visibleActions.length` so it stays consistent when the gate hides an entry mid-day.

**ExamCountdownCard compact-mode hook (Fix #12)** — compact mode (paired-grid alongside NBA) was silently dropping both the "Today's plan" action list AND the "all topics mastered" message. With nothing to do, the card's body ended at the headline and the footer was empty space. Compact mode now surfaces a one-line signal for THIS exam: either `"N actions today · ~Xm →"` linking to the course page, or a tiny "All topics mastered" emerald pill. NBA still owns the single best action across all courses; the countdown card just stops going silent about its own state.

**Tier identity polish (Fixes #11, #15)**:
- `isTierUp(prev, new)` now returns false when `newLevel <= prevLevel`, so a future XP debit / data correction / streak penalty can never accidentally fire the RANK UP overlay (it was symmetric on the boundary, not just on increases — demotions would have triggered the celebration backwards).
- Novice tier glow restored: `GLOW_BY_TIER.novice` flipped from `"none"` to `"pulse"`. The hero frame on a brand-new account was completely static and looked visibly "unfinished" next to every other tier. Pulse is the gentlest animation in the family — combined with Novice's low base glow alpha (0.55) it gives a soft baseline that still reads as alive.

**Process notes worth keeping for next time:**
- `/code-review` at extra-high effort was a strong fit for a cluster of correctness work *after* a feature sprint. The 5-finder × 8-candidate fan-out caught real bugs (Fix #1 hard-DELETE, Fix #6 timezone) that the original implementation reviews missed because they were focused on each feature's happy path. Worth running as a periodic checkpoint, especially before pushing risky multi-file design passes.
- **Cluster fixes by file/area, not by finding number.** Final commits: `33c70e3` (Fix #4) → `50191f5` (Fix #5) → `c208c09` (Fix #7) → `614ff58` (Fix #8 + #9 helpers) → `609fb6f` (Fix #9 envelope adoption across 4 answer routes) → `25f0ea8` (Fix #10) → `c968ef6` (Fix #11 + #15, both touched `level-tier.ts`) → `af9d02f` (Fix #6 + #13, both timezone) → `0abd30e` (Fix #12). Plus the 3 morning commits (`771f185`, `9ac1e4a`, `50b8da5`). The grouping by topical pair (#11+#15, #6+#13) keeps related changes together without forcing artificial granularity.
- The `boss-fight/answer` and `exams/answer` routes don't need `replaced_at` checks — their questions live in different tables. Code review originally claimed all 4 answer routes needed it; narrowing to 2 saved noise. Always trace the FK back to the actual question table before applying a "same-shape" fix.

### 2026-05-30 sprint — 7 features + universal RTL table fix

Seven commits on `pedagogy-clarifier-confidence-quiz` → merged to `main` once pushed. Branch started clean from `6b094e4`; rollback path is `git checkout main; git branch -D pedagogy-clarifier-confidence-quiz`.

Final commit lineage on the branch (oldest first):
```
7d0f164 feat(pedagogy): Confidence rating + "Why was I wrong?" clarifier (Quiz pilot)
b32a699 feat(pedagogy): adaptive difficulty on question regeneration
110e579 fix(stumbles): render question content through MarkdownInline so LaTeX displays
4463fba feat(upload): client-side PDF size cap with tiered warning
d0beda4 feat(streak): freeze tokens — forgiveness mechanic for missed days
d241138 feat(dashboard): Today's stats strip under the hero
e097a75 feat(pedagogy): per-topic cheat sheet generator
```

**Confidence + "Why was I wrong?" clarifier — Quiz pilot (commits `7d0f164` + `35a4f2d`)**
- **Migration 020** — `quiz_answers.confidence` + polymorphic `answer_clarifications` table (`answer_kind` discriminator covers Phase 2 surfaces with zero schema work).
- `src/lib/ai/clarify-answer.ts` — multi-turn Claude wrapper (precedent: `feynman-tutor.ts`), Loremaster persona, confidence-aware system prompt branch (`confident` → surface the gap, `guessed` → meet them where they are, `null` → balanced default), `max_tokens: 1024` per turn.
- **Image-only answer fallback** (fixed in `35a4f2d`): the pilot ships `studentImage: null` hard-coded in the route (YAGNI on Supabase Storage hydration). The system prompt's `studentAnswer || …` fallback now honestly tells Claude *"the student submitted a diagram only — the image is NOT available to you in this conversation. Ask them to describe what they drew before scaffolding the answer."* Previous copy "(image only — see attached)" lied to the model, which then hallucinated a diagram or opened with "describe the image you mentioned" — corrupting the Loremaster opener for the headline Automata-with-state-machine use case.
- `POST /api/clarify` — single endpoint for all answer kinds. Pilot rejects non-`quiz` `answerKind` with classified 409. Ownership chain via `quiz_sessions!inner` join. **Server-side guard**: 6000 total output tokens / session cap, then soft-closes with `{ closed: true, reason: "budget" }`. **The budget guard now runs on BOTH branches** (fixed in `35a4f2d`) — OPEN/resume previously rendered the textarea + Send enabled on a capped session, then yanked the typed turn when CONTINUE returned `closed:true` with stale messages. Now a capped session opens already-closed at mount time → one clear UX state instead of a two-step enabled-then-yanked confusion. **Existing-row lookup uses `.order().limit(1)` not `.maybeSingle()`** so dev React 19 StrictMode double-fire of the open useEffect (which races two opens past the existing-check) doesn't 404 every subsequent continue — `.maybeSingle()` errors on duplicate rows. Phase 2 will add `UNIQUE(answer_kind, answer_id)` + upsert at the schema level.
- **CONTINUE branch UPDATE error check** (fixed in `35a4f2d`): the supabase-js `.update()` call was previously discarded — supabase-js surfaces transient errors in the `{ error }` field instead of throwing, so the surrounding try/catch never caught a failed write. Failed UPDATE returned 200 with the new turn pair, the client rendered it, then a later resume fetched the pre-update DB state and the new turn silently vanished (plus the tokens spent on it). Now mirrors the OPEN branch's INSERT pattern: destructure `{ error: updateErr }`, return classified 500 on failure, client keeps the draft + toasts.
- `PATCH /api/quiz/answers/[answerId]/confidence` — idempotent confidence update. Fire-and-forget from the client; silent on failure (confidence isn't critical-path).
- `POST /api/quiz/answers` — accepts optional `confidence` field (JSON + multipart) + returns `answerId` so the engine can wire the PATCH and the clarifier.
- `ConfidenceRow.tsx` + `ClarifierThread.tsx` — shared components in `components/quiz/` for Phase 2 reuse. Pixel-chip chrome, RTL-aware, draft preserved on error.
- `QuizEngine.tsx` — per-question state extended with `confidence` + `clarifierOpen` + `answerId`. Render block in the feedback motion.div: ConfidenceRow always after grade; `🤔 Help me understand` button only when `score < 0.7`; `ClarifierThread` mounts inline below the button.
- **Pilot scope**: Quiz only. Review/Boss/Exam server-side gated; CheatSheetPanel-style follow-up planned for Phase 2.
- **SM-2 quality changes**: designed in the spec (`docs/superpowers/specs/2026-05-29-pedagogy-clarifier-confidence-design.md`), deferred to Phase 2 when Review adopts the column. Mapping table: `wrong + confident → quality 0` (overconfidence = strongest SR signal), `right + confident → 5`.

**Adaptive difficulty on regeneration (commits `b32a699` + `c1bce53`)**
- `src/lib/adaptive-difficulty.ts` — pure helper `adjustDifficultyForMastery({ baseDifficulty, mastery })`. Returns `{ difficulty, adjustment: "easier" | "harder" | "none" }`. Rules: `sessionsCompleted === 0` or no mastery row → no change (never attempted shouldn't be eased); `mastery_level >= 3` → bump +1 (cap 5); `mastery_level <= 1 AND attempted` → drop −1 (floor 1); otherwise no change. Clamp-swallowed bumps (base=5 + harder, base=1 + easier) report `adjustment: "none"` rather than misleading the dev log.
- Wired into the **single-question regen** (`/api/questions/[id]/regenerate`) and **bulk topic regen** (`/api/topics/[id]/questions?regenerate=1`) routes. Both fetch `user_topic_mastery.mastery_level + sessions_completed` for `(user, topic)` and adjust the `difficulty` param passed to the generator before the AI call. Server-side `console.log` of the adjustment for verification (no UI surface in pilot).
- The bulk topic regen route was missing `dbUser` resolution — added as part of this change. Pre-existing weak ownership check on the topic fetch was **separately fixed in `6cf9a66`** (see Code-review ultra cluster below).
- **Anti-scope:** no UI surface (the existing difficulty stars on questions update naturally when the new question lands). No changes to initial extraction (no user data exists at upload time). Boss + exam generators untouched.
- **Column-name landmine** (fixed in `c1bce53`): the initial commit projected `mastery_level, repetitions` — but `user_topic_mastery` (migrations 001 + 007) has no `repetitions` column; the right column is `sessions_completed`. PostgREST silently returned `{ data: null }` and the helper short-circuited to `adjustment: "none"` for every user. The verification log printed `mastery=none` which is the same string used for the legitimate never-attempted branch, making the failure observationally invisible during manual testing. Lesson: **when verifying a "user-data-anchored" feature, log the raw row, not just the function's verdict** — they confused each other in this case.

**Stumbles LaTeX rendering fix (commits `110e579` + `a8b1a93`)**
- Same bug pattern as the Grimoire `DemonCard` fix on 2026-05-23: `TopicMasteryPanel` Stumbles section was rendering `{q.content}` as plain text in both the truncated summary `<span>` and the expanded `<p>`, so questions with `$DFA$`, `\Sigma`, `\delta` displayed literally.
- **Final shape (after `a8b1a93` correction)**: truncated summary uses `MarkdownInline` (phrasing-only content required inside `<summary>`); expanded view uses `MarkdownContent` wrapped in a `<div>` (block-level — preserves `<p>` paragraph gaps + `<pre>` fenced-code indentation for proof/derivation questions and multi-line pseudocode that `generate-questions.ts` explicitly produces). The original swap-everything-to-`MarkdownInline` patch from `110e579` was right for the `<summary>` but wrong for the expanded view — `MarkdownInline` remaps block nodes to `<span>` by design, so multi-paragraph questions rendered as one continuous blob with no breaks.
- **Pattern reinforcement**: any list / preview surface that renders AI-generated question text needs `MarkdownInline` (inline contexts: `<summary>`, `<p>`, table cells, any phrasing-only parent) **or** `MarkdownContent` (block contexts: standalone block, expanded panel, full-width body). Match the renderer to the parent grammar. Never render `{question.content}` as plain text.

**Client-side PDF upload size cap (commit `4463fba`)**
- `src/lib/upload-validation.ts` — pure helper, `WARN_MB = 20` (warn) and `BLOCK_MB = 32` (Anthropic's PDF document-block limit). Returns `{ tier: "ok" | "warn" | "error", message, sizeMb }`.
- `EpisodeUploadForm.tsx` — dropzone `maxSize` lowered from 50MB to 32MB; new `onDropRejected` callback fires a classified toast naming the file when oversize files are dropped (was silent before). Per-file row chrome flips amber on warn, red on block. Submit blocks if any error-tier file remains (defense in depth — dropzone should reject upstream).
- Server-side `episode-error.ts` PDF_TOO_LARGE classifier (from 2026-05-24) remains as the safety net for anything that slips past client-side.

**Streak freeze tokens (commits `d0beda4` + `36cea47`)**
- **Migration 021** — `users.streak_freeze_tokens INT NOT NULL DEFAULT 0`.
- `src/lib/streak.ts` — pure helper `computeStreakUpdate({ currentStreak, freezeTokens, lastStudyDate, today })` returning `{ newStreak, newFreezeTokens, action, tokensUsed, tokenEarned }`. Action taxonomy: `first-study` / `same-day` / `continued` / `frozen` / `reset`. Constants: `MAX_FREEZE_TOKENS = 3`, `STREAK_MILESTONE_DAYS = 7`. **All-or-nothing burn** — if gap exceeds available tokens, streak resets and tokens are PRESERVED (no partial burn — fairer).
- Wired into all 3 complete routes (`quiz` / `boss` / `review`). Each route's response now includes `newStreak` / `streakAction` / `freezeTokensUsed` / `freezeTokenEarned` / `freezeTokensRemaining` so the client can toast. The boss-fight route initially shipped with `newStreak` missing from the response object (fixed in `36cea47`) — the `freeze-toast.ts` helper reads `data.newStreak ?? 0`, so a successful streak save on a boss fight rendered *"❄ Streak Freeze used — your 0-day streak holds"* (the literal opposite of the celebratory promise). One-line fix: include `newStreak` in the response.
- `src/lib/freeze-toast.ts` — shared helper `showFreezeToasts(data)` called from all 3 engines' completion handlers. Burn toast: *"❄ Streak Freeze used — your N-day streak holds."* Earn toast: *"❄ +1 Streak Freeze earned!"*
- `DashboardHeroCard.tsx` — `❄ N` chip next to the streak day count inside the Streak stat tile. Always visible (cyan when held, slate when empty) so the mechanic is discoverable; tooltip explains earning.

**Today's stats strip (commit `d241138`)**
- `src/components/dashboard/TodayStatsStrip.tsx` — server component, parallel queries against `quiz_sessions` / `boss_fight_sessions` / `review_sessions` filtered to `completed_at >= today_midnight_UTC`. Mirrors the CourseStudyReport pattern.
- 4 chips: Questions / Accuracy / Minutes / XP earned. Accuracy color-banded (emerald ≥85, amber ≥70, red below). Minutes capped at 1h per session (same anti-AFK pattern as TopicMasteryPanel).
- **Renders null when there's no activity yet today** so a fresh-morning dashboard isn't cluttered with 0s — TodaysMission already handles the pre-activity "go study" CTA.
- Wired into `dashboard/page.tsx` immediately under the DashboardHeroCard.

**Per-topic cheat sheet generator (commit `e097a75`)**
- **Migration 022** — `topics.cheat_sheet TEXT` + `topics.cheat_sheet_generated_at TIMESTAMPTZ`. Cached on the topic row (no separate table — column adds load only when explicitly selected).
- `src/lib/ai/generate-cheat-sheet.ts` — Loremaster persona, `max_tokens: 1536`, single non-streaming Claude call. Sections: Key definitions / Core formulas / Worked example / Common pitfalls.
- `GET + POST /api/topics/[id]/cheat-sheet` — GET returns cached content + timestamp; POST generates fresh + overwrites. Ownership chain via topic → episode → course → user. Classified error envelope on Claude failure (502).
- `CheatSheetPanel.tsx` (client) — cold state with amber `FORGE CHEAT SHEET` button; cached state with `REFORGE` + `PRINT` buttons + generated date + `Cmd/Ctrl+P` hint. Render via MarkdownContent. Pixel-bordered amber chrome matches Tier-B+ vocabulary.
- Wired into topic detail page immediately after the PDF viewer so source + cheat sheet sit adjacent in the study flow.
- **Hebrew + LaTeX bidi prompt rules** (iterated twice on Max's feedback): `$...$` inline math is **FORBIDDEN** on any line containing Hebrew characters. All math goes on its own line as `$$display$$` blocks with blank lines around it. Math symbols in Hebrew prose use Unicode (ε, Σ, δ, ⊆, →, q₀) NEVER LaTeX. `\text{Hebrew}` banned inside math blocks. Latin acronyms (NFA, DFA) stand alone with whitespace in Hebrew prose. Worked example baked into the prompt to anchor compliance.
- **Iteration journey** worth remembering: first attempt allowed inline `$R$` in Hebrew prose → bidi scrambled lines and visually duplicated content. Second iteration banned inline math completely + added explicit "rules + worked example" structure → fixed.

**MarkdownContent RTL table refactor (bundled with cheat sheet commit, universal benefit)**
- Previously: MarkdownContent force-wrapped every `<table>` in `<div dir="ltr">` and applied `dir="ltr"` to every `<th>` / `<td>`. Intent was to keep process-timing tables and pseudocode columns positionally stable in Hebrew prose contexts. Side-effect: Hebrew-content tables (concept | definition style) showed columns in LTR visual order — first column on the left when it should be on the right.
- Fix: removed `dir="ltr"` from the table wrapper (inherits parent direction now → Hebrew parent → RTL columns flip naturally); changed `dir="ltr"` on `<th>` / `<td>` to `dir="auto"` (cell content auto-detects — Hebrew text reads RTL, math/Latin cells read LTR via the existing `.katex { unicode-bidi: isolate }` rule). `text-left` → `text-start` so alignment follows direction.
- **Universal benefit**: applies to every surface that renders Markdown — cheat sheet, quiz feedback, review feedback, debrief, scroll, stumbles, Grimoire. Hebrew quiz tables now flow RTL too.
- **Risk flagged in commit message**: if a Hebrew-context table uses positional column ordering (e.g., a process scheduling table with `Process | Arrival | Burst`), columns will now appear in RTL visual order. For Automata material (concept/definition tables) this is correct; flag if anything regresses in non-CS-theory courses.

**Process notes worth keeping for next time:**
- **React 19 + Next.js dev StrictMode double-fires `useEffect`** in development mode, which races concurrent API calls past existence-checks and creates duplicate DB rows. The `.order().limit(1)` defensive read pattern (vs `.maybeSingle()`) handles the duplicate at read time without needing a UNIQUE constraint. Phase 2 still wants the constraint for production correctness, but the read-time fix unblocks pilot testing in dev.
- **Hebrew + LaTeX cheat sheets are genuinely hard.** Two prompt iterations needed even with explicit rules. The winning structure: explicit BAN list + positive RULES list + WORKED EXAMPLE inside the prompt. Worked example anchors Claude to the desired output shape better than rules alone.
- **MarkdownContent global behavior changes are surprisingly safe** in this codebase. The table direction fix applied universally and only one risk vector emerged (positional Hebrew tables — uncommon in Automata material). When a Markdown-renderer behavior is "wrong" for one surface, check whether it's wrong everywhere — often the fix belongs at the renderer, not the consumer.
- **Test-then-push-if-loved discipline** worked well across 7 features. Each feature got its own focused commit on the same branch; the branch stays unpushed until Max's overall verdict. Workflow scales: features compound on each other in the branch without polluting `main` until ready.
- **The session also surfaced a bug-class to remember**: `MarkdownContent` had been the silent source of two separate bidi issues today (Stumbles LaTeX → fixed with `MarkdownInline`; tables LTR → fixed at MarkdownContent itself). Renderer surfaces that touch AI output are the highest-risk fault lines in i18n correctness. Audit when adding any new Markdown surface.

### `/code-review ultra` cluster on the 2026-05-30 sprint (same evening)

After the 7-feature branch was pushed to `main`, ran `/code-review ultra` (multi-agent cloud review, deeper than the local `/code-review` skill). Surfaced 12+ ranked findings against the sprint's diff; 5 were verified bugs and shipped immediately as focused single-fix commits. Lineage on `main`: `c1bce53` → `36cea47` → `35a4f2d` → `6cf9a66` → `a8b1a93`. The 5 fixes already mentioned inline above (see the relevant feature subsections); cataloguing here so the ultra-review cluster is searchable as one event.

**1. `c1bce53` — adaptive difficulty dead-code column bug** (`merged_bug_001`)
Both regen routes projected `mastery_level, repetitions`, but the column is `sessions_completed` (migrations 001 + 007). PostgREST returned 400 / column 42703, `.maybeSingle()` yielded `{ data: null, error }`, both call sites destructured only `{ data: masteryRow }`, so masteryRow was always null and `adjustDifficultyForMastery` short-circuited to `{ adjustment: "none" }` for every user. The verification `console.log` printed `mastery=none` — the same string used for the legitimate never-attempted branch — making the failure observationally invisible during manual testing. Touched: `adaptive-difficulty.ts` (rename `repetitions` → `sessionsCompleted`), both regen routes (SELECT + read), bundled secondary fix to make clamp-swallowed bumps report `"none"` instead of misleading "harder/easier".

**2. `36cea47` — boss-fight `/complete` must return `newStreak` for freeze toast** (`bug_002`)
`freeze-toast.ts` builds the burn message from `data.newStreak ?? 0`. Quiz + review `/complete` both returned `newStreak`; boss-fight shipped on `d0beda4` with every freeze field EXCEPT `newStreak`. Result: any successful streak save on a boss fight rendered *"❄ Streak Freeze used — your 0-day streak holds"* (literal opposite of the celebratory promise). When the save coincided with a 7-day milestone the next toast immediately fired *"❄ +1 Streak Freeze earned!"* contradicting itself. One-line fix.

**3. `35a4f2d` — three clarifier robustness gaps** (`bug_009` + `merged_bug_006`)
- **Honest image fallback**: pilot ships `studentImage: null` but the system prompt's image-only fallback said *"(image only — see attached)"*. Claude was told an image existed and saw none — hallucinated diagrams or opened with *"can you describe the image you mentioned"*. New fallback names the constraint and pivots Claude into asking the student to describe their diagram. Honors the YAGNI on hydration while making the clarifier useful instead of broken on the headline Automata diagram-answer path.
- **CONTINUE swallows UPDATE errors**: `.update(...)` result was discarded. Failed write returned 200 with the new turn pair, client rendered it, next resume fetched pre-update state from DB — new turn silently vanished + tokens gone. Mirrored OPEN branch's INSERT error pattern (destructure `{ error }`, return classified 500).
- **OPEN/resume ignored budget cap**: 6000-token guard was only at CONTINUE. A capped session reopened with textarea + Send enabled; user typed, hit Send, optimistic user turn was overwritten when CONTINUE returned `closed:true` with stale messages. Applied the same guard at resume so a capped session opens already-closed at mount.

**4. `6cf9a66` — bulk topic regen IDOR ownership filter** (`bug_010`, severity pre-existing)
Pre-existing IDOR: any Clerk-authenticated user could `POST {regenerate:true}` against any `topicId` and (a) soft-replace every live question on the victim's topic, and (b) fire a billable `generateTopicQuestions()` Claude call against Max's spend cap. The topic SELECT used `episodes!inner(... courses!inner(...))` but `!inner` only requires the relation to *exist*, not that the row belongs to the requester — and the only `.eq()` was on the topic id. The `b32a699` adaptive-difficulty wiring added a `dbUser` fetch + `user_topic_mastery` lookup *inside* this insecure handler — didn't introduce the IDOR but expanded the surface running under it. Fix mirrors the per-question regen route: resolve `dbUser` first, project `courses.user_id` in the SELECT, add `.eq("episodes.courses.user_id", dbUser.id)` to the topic fetch, drop the now-duplicate dbUser lookup from the adaptive-difficulty block. Cross-tenant attempt returns 0 rows → 404, not target's topic data.

**5. `a8b1a93` — Stumbles expanded view uses MarkdownContent so block structure renders** (`bug_012`, severity nit)
The `110e579` Stumbles LaTeX fix swapped both render sites to `MarkdownInline`. Truncated `<summary>` is correct (summaries require phrasing content). The EXPANDED `<details>` view was the regression: `MarkdownInline` by design remaps block-level nodes (`<p>`, `<pre>`) to `<span>`, so multi-paragraph + fenced-code questions render as one continuous blob (no paragraph gaps, no preserved code-block indentation). Generated questions routinely have block structure — `generate-questions.ts` explicitly instructs Claude to use fenced ```` ``` ```` blocks for multi-line pseudocode, and proof/derivation questions have paragraph breaks. Fix scoped to expanded view only: `<MarkdownInline>` → `<MarkdownContent>` + wrapping `<p>` → `<div>` (nesting block elements inside `<p>` is invalid HTML; `MarkdownContent` emits its own `<p>`/`<pre>`/`<ul>`).

**Process notes from this cluster:**
- **`/code-review ultra` (cloud) catches a different class of bugs than local `/code-review`.** Local sweep on the same diff missed the column-name bug (silent dead code, no error to grep), the IDOR (looked plausible because `!inner` is everywhere), the renderer-mismatch (visually subtle), the missing `newStreak` (UX-bug, not a code smell). The cloud review's multi-agent fan-out + adversarial verification found all five. Worth budgeting at the END of a feature sprint — not after every commit, but before declaring the sprint shipped.
- **Severity labels from the ultra review map cleanly to ship priority.** `bug_002` (freeze toast wrong number — visible to every user) shipped first. `bug_010` (pre-existing IDOR) shipped immediately since the new feature was running under it. `bug_012` (nit) still shipped — fixed correctly, low risk, kept the sprint visually polished.
- **Single-fix commits across the cluster** (one fix per commit, focused message tying back to the ultra-review finding id). Made the post-sweep diff trivially reviewable and gave clean per-fix rollback handles.

### Subject-icon sigils on course tiles (2026-05-30 evening)

Final shipment of the day on `main` (commit `4443679`). Each course tile in the dashboard "Your Realm" grid now renders one large faded Lucide icon as a thematic ornament in the bottom-right corner. Identity is *purposeful* — mapped from the course subject, not decorative noise.

- `src/lib/course-subject-icon.ts` — pure helper `getCourseSubjectIcon({ title, themeName })` returns one of 11 string-typed `CourseSubjectIcon` slugs. First-match-wins on a case-insensitive keyword scan over the combined haystack. **Order matters** — specific terms above generic ones (e.g. "quantum mechanics" matches physics before generic mechanics). Fallback when nothing matches: `"Sword"` — the RPG-coded default.
- Mapping (kept as data, not React, so the helper is unit-testable):
  - `Workflow` → automata / theory of computation / Turing / computability / complexity theory
  - `Code2` → algorithms / programming / software / compiler / data structures / OS / CS
  - `Compass` → calculus / algebra / geometry / number theory / discrete math / linear algebra / topology / trig / math
  - `Atom` → physics / quantum / optics / relativity / thermodynamics / electromagnetism
  - `FlaskConical` → chemistry / biochem
  - `Leaf` → biology / ecology / genetics / molecular bio
  - `Brain` → psychology / cognitive / neuroscience
  - `TrendingUp` → economics / finance / statistics / probability
  - `Languages` → language / linguistics / grammar / Hebrew / Arabic / English composition / literature
  - `Scroll` → history / philosophy / ethics / religion
  - `Sword` → fallback
- `src/app/dashboard/page.tsx` — `SUBJECT_ICON` const maps the slug → the actual Lucide component (kept on the consumer side so the helper stays React-free). Sigil renders as `<SigilIcon className="absolute -bottom-3 -right-3 w-24 h-24 text-white opacity-[0.07]" strokeWidth={1.5}/>` with `pointer-events-none` so the parent `<Link>` keeps the click target. Hover bumps to `opacity-[0.10]` for a subtle "alive" cue.
- **Procedural patterns attempted first** (dots/grid/stripes) — felt ugly + competed with foreground text. Reverted before commit. One purposeful icon per tile reads cleanly. **Lesson**: when a tile feels visually empty, prefer ONE meaningful identifier over generic decoration.

### Confidence-weighted SM-2 on the Quiz path (2026-06-01)

First Phase-2 confidence shipment: folds `quiz_answers.confidence` (captured per migration 020) into the SM-2 quality calculation on Quiz `/complete`. Review / Boss / Exam SR paths unchanged this round.

**Files touched:**
- `src/lib/spaced-repetition.ts` — added `aiScoreToQuality`, `adjustQualityForConfidence`, `computeNextReviewFromQuality`, `describeConfidenceEffect` (all pure helpers). The legacy `computeNextReview(scorePct, …)` is now a thin wrapper delegating through `scoreToQuality` → `computeNextReviewFromQuality`. Review's call site is unchanged in behavior.
- `src/app/api/quiz/sessions/[sessionId]/complete/route.ts` — added a fresh SELECT for persisted `(ai_score, confidence)` rows (the route never queried `quiz_answers` before — `answers` arrive via request body, and confidence is patched in post-grade via `PATCH /api/quiz/answers/[answerId]/confidence`, so the DB is the source of truth). Computes per-answer modulated quality, averages across the session, rounds, calls `computeNextReviewFromQuality`. Computes `confidenceEffect` for the indicator chip and includes it in the JSON response.
- `src/components/quiz/QuizEngine.tsx` — threads `confidenceEffect` through `sessionSummary` state into the `<SessionDebrief>` prop (3 small changes, 6 lines total).
- `src/components/quiz/SessionDebrief.tsx` — renders the indicator chip when non-null (red `AlertTriangle` / emerald `Sparkles` / amber `Dice5` with peer `pixel-border` + 4 corner-nail vocabulary). Spring-eased mount at 0.7s delay so it lands after the XP counter animation.

**The four-cell symmetric grid (canonical reference):**

| Confidence  | Wrong (< 0.7) | Right (≥ 0.7) |
|-------------|---------------|---------------|
| `confident` | **force 0**   | **force 5**   |
| `guessed`   | base          | **min(base, 3)** |
| `unsure`    | base          | base          |
| `null`      | base          | base          |

Per-answer quality is `aiScoreToQuality(ai_score)` then modulated by the grid; session quality is the rounded average. Server log line: `[quiz/complete] SR: base=N confidence-adjusted=N (M answers; effect=K; interval=Dd)`.

**Indicator chip priority** (highest-priority signal wins when a session has multiple):
1. Any `confident + wrong` → `overconfident-stumble` (red) — *"Confident but stumbled — the trial returns sooner."*
2. Else any `confident + right` AND `adjustedQuality > baseQuality` (strict) → `confident-mastery` (emerald) — *"Mastered with confidence — pushed deeper into the queue."*
3. Else any `guessed + right` → `lucky-win` (amber) — *"Lucky guess — back on the queue soon."*
4. Else → `null` (chip hides).

The **strict `>` guard** on `confident-mastery` catches two cases where the chip would otherwise lie: (a) a perfect session where `baseQuality === 5` already (confident-right answers can't push past 5 — SM-2 produces identical output); (b) a session with confident-right + guessed-right where the guessed-right `min(base, 3)` cap drags the average back to the pre-confidence baseline. Originally the spec said `>=`; ultra-review on Task 1 caught the bug and the implementation ships with `>`. Don't backslide.

**Code-review pattern note** worth keeping: peer pixel-nail vocabulary uses `top-1.5 / bottom-1.5 / left-1.5 / right-1.5` + `z-[2]` on the nail spans. Tasks 3+4 initial commit had `top-1 / bottom-1` (4 px inset instead of the standard 6 px) — caught in code review. When adding a new pixel-bordered chip, grep `pixel-border` + `bg-red-400 z-` (or similar) in `src/components/dashboard/` or `src/components/course/` to verify peer offsets before committing.

**Phase 2 follow-up still open:** Review's `confidence` column + UI + same modulation in Review `/complete`. Boss + Exam don't drive SR so no plan to add confidence there for SM-2 reasons (could still happen for clarifier).

**Spec:** `docs/superpowers/specs/2026-06-01-confidence-weighted-sm2-design.md`. Plan: `docs/superpowers/plans/2026-06-01-confidence-weighted-sm2.md`. `docs/` is gitignored on purpose for laptop-local spec drafts; both files are committed in this round.

### Lucky-guess clarifier on the Quiz path (2026-06-01)

Natural follow-on to the confidence-weighted SM-2 shipment from the same day. Closes the loop on the SessionDebrief lucky-win chip: when a student rates a right answer as "I guessed", an inline `HEAR THE LOREMASTER'S TAKE →` pixel chip appears beneath ConfidenceRow. One tap fetches a single-paragraph Loremaster explanation of why the answer is right and what trap made guessing tempting. No multi-turn chat — the single-shot constraint is the pedagogical design.

**Files touched:**
- `src/lib/ai/clarify-answer.ts` — `buildSystemPrompt` is now a thin dispatcher on `(ctx.score, ctx.confidence)`. The legacy body became `buildWrongAnswerPrompt` (unchanged verbatim). New `buildLuckyGuessPrompt` produces a one-paragraph explainer: open by naming the trap, close with the correct reasoning, no preamble, no follow-up question. Loremaster persona applied via the existing `withCoachPersona` wrapper.
- `src/app/api/clarify/route.ts` — added a server-side single-shot guard inside the CONTINUE branch. If the answer is `ai_score >= 0.7 && confidence === "guessed"`, the route returns a classified 409 with code `SESSION_CLOSED` — defends against any future client trying to send follow-up turns on a lucky-guess row. OPEN branch unchanged.
- `src/lib/ai-error.ts` — added `SESSION_CLOSED` to the `AiErrorCode` union. Distinct from `QUESTION_RETIRED` (which signals the underlying question changed) and `UNKNOWN` (which implies retry might succeed). The clarifier's CONTINUE-on-lucky-guess rejection uses this code so misconfigured clients can distinguish "session intentionally closed after one turn" from generic failure.
- `src/components/quiz/LuckyGuessExplanation.tsx` (new, render-only client component) — collapsed → loading → open state machine. NO auto-probe on mount (auto-probing would fire Claude every time the component mounts; spec §3.4). Revisit-within-session requires a re-tap but the cached lookup returns instantly. Amber + Dice5 vocabulary; peer pixel-nail offsets (1.5 + z-[2]). Respects `prefers-reduced-motion` and sets `aria-busy` during fetch.
- `src/components/quiz/QuizEngine.tsx` — one import + one render branch alongside the existing wrong-answer clarifier. Predicate `score >= 0.7 && confidence === "guessed" && answerId` is mutually exclusive with the wrong-answer's `score < 0.7`.

**No migration.** Reuses the polymorphic `answer_clarifications` table from migration 020 — `messages: [oneAssistantTurn]` with `total_turns: 1` is a valid state. The server's existing-row lookup makes revisits cached for free.

**The dispatch (canonical reference):**

```ts
function buildSystemPrompt(ctx: ClarifierContext): string {
  const isLuckyGuess = ctx.score >= 0.7 && ctx.confidence === "guessed";
  return isLuckyGuess ? buildLuckyGuessPrompt(ctx) : buildWrongAnswerPrompt(ctx);
}
```

Both `openClarifier` and `continueClarifier` call this builder unchanged. The dispatcher pattern means future answer-type variants (e.g., "you got partial credit, talk through what's missing") can land as new prompt builders without touching the route or component shape.

**Cost:** single Claude call per lucky-guess answer where the user opts in. Typical output 150–250 tokens (the prompt's 3-5-sentence constraint keeps responses tight). Cached revisits cost zero. `max_tokens` stays at the 1024 default from `openClarifier` — no signature change needed.

**Phase 2 still open:** Review / Boss / Exam clarifier expansion (A2) lifts the `answerKind !== "quiz"` gate for both wrong-answer AND lucky-guess simultaneously. Confidence column needs to land on `review_answers` first; SM-2 modulation in Review `/complete` is the third leg.

**Spec:** `docs/superpowers/specs/2026-06-01-lucky-guess-clarifier-design.md`. Plan: `docs/superpowers/plans/2026-06-01-lucky-guess-clarifier.md`.

### Visual polish session — Course Map alive + boss states, profile reshuffle, dashboard "Urgency Breathes" (2026-06-10/11)

A looks-only session (Max: "work on the looks, no new functions"). Three shipments, zero logic changes. Brainstormed via the visual-companion mockup server (`.superpowers/brainstorm/`, gitignored); each direction was picked from 2–3 rendered options before implementation.

**1. Course Map — "calm cards + dramatic boss" (commits `b392699` spec + `888e102` impl, merged + pushed)**
- Episode cards swap flat `bg-slate-900/95` for a status-tinted gradient + `hud-hero-texture` dot-matrix overlay. `--alive-rgb` flips indigo → emerald with the existing completion state so ALL chrome (border / nails / number badge / fill) transitions together.
- Boss tile restyled per existing state (no new states): dormant = faint sealed red wash (`--throne-a: 0.06`); awakened = red throne (`boss-throne-bg` + bigger `boss-sigil-glow` skull, `w-12` + `z-[1]`); victory = amber throne. **Red = live encounter, amber = victory** — the mockup originally showed amber-when-ready; corrected to honor the app's locked danger/win semantics before implementation (Max signed off).
- Preview trick worth reusing: a temporary `?preview=mastered` URL-param override in the course page forced episode 1 to render fully-mastered + boss-defeated so Max could see the emerald/victory states in the LIVE component without DB writes. Removed via `git restore` before commit. (A DB-fabrication attempt for the same purpose was blocked by the permission classifier — the view-only page-level override is the right pattern.)
- Spec: `docs/superpowers/specs/2026-06-10-course-map-alive-boss-design.md`.

**2. Profile reshuffle — Overview-first (uncommitted at entry-write time, approved)**
- New tab semantics: **OVERVIEW = analytics** (Study Activity heatmap moved in from Journey, then Lifetime Stats, Truesight), **JOURNEY = the adventure** (Daily Review CTA leads, then Recent Quests, Topic Mastery, Closest Trophies, Latest Honors — trophy cluster ends the tab in amber treasure). Trophy Case unchanged.
- `ProfileTabs.tsx`: `defaultValue="overview"` + Overview moved leftmost (file convention: default tab sits leftmost). `page.tsx`: five sections relocated verbatim — no logic touched.

**3. Dashboard "Urgency Breathes" (uncommitted at entry-write time, approved)**
- From the 3-way mockup (Quiet Depth / Urgency Breathes / Everything Hums) Max picked B: depth everywhere, motion only where it means something.
- `.episode-card-alive` renamed → **`.card-alive`** (it was already generic via `--alive-rgb`). Applied + texture spans across the widget stack: TodayStatsStrip (indigo), ExamCountdownCard (new `urgencyAliveRgb()` helper beside its urgency-class helpers), NextBestActionCard (new `rgb` field on `TIER_PALETTE`), ReviewQueueCard (cyan / urgent orange), TodaysMission (amber/indigo), GrimoireWidget (purple/slate). A `.rpg-card.card-alive:hover` re-assertion stops rpg-card's flat hover bg from wiping the gradient.
- **Exactly one widget breathes**: new `.widget-breathe` (3s shadow + border pulse via `--w-rgb`) on the NBA card only, tinted by the displayed action's tier — "the most urgent thing breathes" falls out of NBA's existing S/A/B ranking with zero new computation. Reduced-motion guard freezes it to a static mid-glow.
- **Hero card untouched on purpose** — recon showed it already had the living-HUD pieces (tier-glow frame, rank-chip shimmer, and a pre-existing 2.8s XP sweep on `.pixel-xp-bar-fill::before`).
- Spec: `docs/superpowers/specs/2026-06-11-dashboard-alive-design.md`.

**4. THE BUG: `rgba(var(--x), a)` is invalid CSS and fails silently.** Discovered while verifying the dashboard pass via computed-style checks (`getComputedStyle(...).backgroundImage === "none"` despite the rule existing in CSSOM and the var resolving). Space-separated channel triplets with a comma alpha are not in the CSS Color grammar → **invalid at computed-value time → the entire shorthand declaration computes to none/transparent, no console error, no DevTools strikethrough at authoring time**. Consequence: the Course Map gradients approved that morning had never rendered — the cards were transparent and the "depth" was the starfield showing through (the boss-throne red was the blurred arena halo bleeding through a transparent tile). Fix: modern slash syntax `rgb(var(--x) / a)` across `card-alive`, `boss-throne-bg`, `boss-sigil-glow`, and the `widget-breathe` keyframes; base fills deliberately kept semi-transparent (`rgb(15 23 42 / 0.80)` cards / `0.78` throne) to preserve the airy starfield look Max had approved. Verified post-fix: real gradients on all five widgets + live mid-interpolation shadow values on the breathe.

**Process notes:**
- The visual-companion flow (mockup 2–3 directions → click to pick → implement → judge in browser) worked twice in one session; Max mixes directions naturally ("B's boss with A's calmer cards").
- Verify CSS *computed*, not just rendered-looks-nice: a screenshot approved the broken transparency. `getComputedStyle` + CSSOM rule-walk via Playwright `browser_evaluate` is the cheap, decisive check for "is this declaration actually applying".
- Backend permission-classifier outage mid-session: shell (git/tsc) blocked for a stretch; file edits + Playwright kept working, so implementation continued and git work was queued as tasks. Pattern: log the queue, keep building, batch commits when the shell returns.

### Progress correctness pass (2026-12-30)

- Quiz, boss and exam completion now pay XP once, score from saved answers and check session ownership. Before: a perfect quiz could drop mastery 5 to 3, and repeating the request paid again.
- Dashboard "Mastered", "Sessions" and course progress read columns that never existed, so they always showed 0. They are now counted from `user_topic_mastery` and `quiz_sessions`.
- Streaks use the student's local day; finishing a Feynman lesson now counts toward the streak.
- PDF extraction runs inside `after()` with `maxDuration = 300`; interrupted extractions surface as failed after 10 minutes.
- Still on UTC days: TodayStatsStrip, achievements, daily scroll, rune queue-clear bonus, profile heatmap.
