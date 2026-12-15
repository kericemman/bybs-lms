# Application Cycle Configuration

Application cycles are separate records linked to existing `Cohort` documents. They describe a public fellowship opportunity and its application window; they do not change `Cohort.status`, create applicants, or enroll portal users.

## Lifecycle and availability

`publicationStatus` is an administrative visibility control (`draft`, `published`, or `archived`). `applicationStatus` is an administrative override (`automatic` or `closed`). The effective public/admin state is calculated by the API at request time:

- `draft`: not published.
- `archived`: explicitly archived and never included in public results.
- `closed`: manually closed, or the published closing instant has passed.
- `upcoming`: published, in automatic mode, and before the opening instant.
- `open`: published, in automatic mode, and within the configured UTC window.

No background scheduler or redeployment is needed for a window to open or close. Reopening restores automatic date-based behavior. Dates are persisted as UTC instants; schedule clock times and displayed dates are interpreted using the stored IANA timezone (default `Africa/Harare`, CAT).

## API

Administrator endpoints require an authenticated `admin`, `adminManager`, or `superAdmin` account:

- `GET /api/application-cycles` supports pagination, search, cohort, and effective-status filters.
- `POST /api/application-cycles` creates a draft by default.
- `GET /api/application-cycles/:id` retrieves an administrator detail view.
- `PATCH /api/application-cycles/:id` edits validated configuration and publication settings.
- `POST /api/application-cycles/:id/close` closes applications immediately.
- `POST /api/application-cycles/:id/reopen` restores automatic date-based availability.
- `POST /api/application-cycles/:id/archive` archives without deleting the record.

Public read-only endpoints are rate limited and return a whitelist of published, non-archived opportunity fields:

- `GET /api/public/application-cycles`
- `GET /api/public/application-cycles/:slug`

Public responses do not include ObjectIds, audit actors, admission capacity, internal notes, or applicant records. An archive/reset operation first snapshots application cycles and fellowship applications with the other program records; cohort deletion is blocked while a cycle or application references it.

## Public application flow

The public LMS homepage links to `/apply/:slug` only while a cycle is open. The application SPA rechecks public cycle state, and every write endpoint independently enforces the open window.

Applicants are stored in a separate `FellowshipApplication` collection linked to the cycle and cohort. They are not LMS `User` records and are never automatically accepted, enrolled, or assigned a role. Four application sections collect personal information, applicant responses, scheduling/preferences, and consent. Draft updates are token-authorized; raw access and resume tokens are never stored, and resume tokens expire after seven days and are consumed atomically once. An email address is verified through a one-time link before submission. A partial unique database index prevents a second submitted application for the same normalized email and cycle; a submission reference is generated and a confirmation email is attempted after durable submission.

Applicant routes use `Cache-Control: no-store`, rate limits, schema validation, plain-text sanitization, and only expose draft contents to the bearer of its short-lived access token. Resume-by-email always gives the same response whether or not a matching draft exists. Email delivery status is stored with the application; failed email delivery does not discard the draft or undo a submitted application. The application form includes BYBS's linked Privacy Policy and records the consent version and timestamp at submission.

Applicant API endpoints:

- `POST /api/public/applications/:slug/start` creates a draft for an open cycle.
- `POST /api/public/applications/:slug/resume` requests an email resume link with an enumeration-safe response.
- `POST /api/public/applications/verify-email` atomically consumes a one-time link and issues a short-lived draft token.
- `GET /api/public/applications/draft` and `PATCH /api/public/applications/draft` read/update a draft using its bearer token.
- `POST /api/public/applications/draft/resume-link` requests a new resume link from an active draft session.
- `POST /api/public/applications/submit` verifies completion, consent, email verification, cycle state, and uniqueness before submission.

## Administrative application management

The existing admin Applications navigation contains Overview, All applications, Selection, Assessment criteria, and Application cycles. Management routes allow `admin`, `adminManager`, and `superAdmin`; final decisions, criteria administration, bulk assignment, email communication, selection comparisons, and exports are restricted to `admin` and `superAdmin`. `adminManager` serves as the existing reviewer account and sees only applications with an active reviewer assignment. Mentor and mentee roles cannot list, view, assess, or export applications.

- `GET /api/admin/applications/overview` returns selected-cycle/date-window aggregate counts and submitted-only distributions. Drafts contribute only an incomplete count and are not included in response distributions.
- `GET /api/admin/applications` returns backend-paginated, searchable and sortable summaries. Submitted is the default status. Draft rows are summary-only and cannot be opened as full application details.
- `GET /api/admin/applications/:id` returns the original submitted answers and status history, excluding tokens. Administrative notes are hidden from reviewers.
- `POST /api/admin/applications/:id/notes` and `PATCH /api/admin/applications/:id/notes/:noteId` add/edit private plain-text coordination notes with author and timestamps. Reviewer accounts cannot read or edit these notes. Applicant answers remain unchanged.
- `GET /api/admin/applications/export` streams filtered submitted applications as CSV. It excludes drafts, tokens, database IDs, and internal notes; spreadsheet formula-like values are prefixed safely. An audit event records the export format and row count without storing applicant data or query values.

## Admissions review and selection (Phase 5)

Application status now follows backend-enforced transitions: `draft -> submitted -> underReview -> shortlisted/waitlisted/accepted/rejected/withdrawn`, with decision-stage transitions between shortlist and waitlist and to terminal outcomes. A status event stores actor, previous/new state, reason, and timestamp. Original application response fields are not rewritten by review decisions.

Active reviewer assignments and assignment changes are stored on the application. `adminManager` accounts must be assigned to see an application or its own assessment records; assignments and reviews are not accessible to mentors or mentees. `admin` and `superAdmin` are final decision-makers and can view all assessments. Reviewer actions do not grant final-decision permission.

Each cycle starts with five fellowship-related criteria (motivation, growth goals, alignment, commitment/availability, and community contribution), weighted 20% each. Authorized decision-makers may edit their description, guidance, maximum score, and weights before any review record exists; weights must total 100 and every key is fixed to the allowed set. Criteria are locked when assessment begins. Each review revision snapshots its rubric version and criteria, calculates its weighted score server-side, and preserves submitted revisions when amended. No demographic, occupation, financial, device, or connectivity fields are score inputs.

Admissions API additions:

- `GET /api/admin/applications/admissions-overview` provides cycle-scoped workflow counts and reviewer workload; the reviewer role receives only its own assigned workload.
- `GET /api/admin/applications/reviewers` returns active administrator identities for allocation.
- `PUT /api/application-cycles/:id/criteria` configures the fixed assessment rubric before reviews begin.
- `PUT /api/admin/applications/:id/reviewers` and `POST /api/admin/applications/reviewers/bulk` assign/reassign reviewers while retaining assignment history.
- `GET /api/admin/applications/:id/reviews`, `PUT /api/admin/applications/:id/reviews/draft`, and `POST /api/admin/applications/:id/reviews/submit` read authorized assessment history, save incomplete drafts, and submit immutable revisions.
- `GET /api/admin/applications/selection` compares same-cycle applications, filters by state and completed-review score, and never derives decisions from scores.
- `POST /api/admin/applications/:id/decision` requires a decision-maker, validates transitions and reasons for terminal decisions, records status history, and warns before exceeding configured admission capacity.
- `GET /api/admin/applications/communications/preview`, `POST /api/admin/applications/communications`, and `POST /api/admin/applications/communications/:communicationId/retry` preview, explicitly send, track, and manually retry applicant-facing mail. Unique per-application operation keys prevent retry duplication. Templates contain no reviewer notes, rubric scores, or comments; acceptance explicitly states further admission confirmation and onboarding instructions will follow. No LMS accounts or credentials are generated.

Communication `sent` means the configured email provider accepted the send request; delivery/bounce confirmation is not claimed because provider webhooks are not currently configured. Each send attempt and failure state remains visible in the Selection workspace, with explicit retry for failed or unconfigured attempts.

`ApplicationReview` and `ApplicationCommunication` are additive collections with indexes created at startup. Audit metadata for admissions actions records identifiers, action types, counts, versions, and delivery status only; it excludes applicant responses, rubric content, scores, reviewer comments, and decision reasons. The legacy beta application system and previous cohort learning records are not modified.

The application collection includes compound status/cycle/date indexes for administrative filtering and sorting, as well as indexes for applicant name and email lookup. Startup creates declared application indexes additively with `createIndexes()`; it does not drop indexes or alter existing LMS collections. Overview aggregates use one faceted aggregation and group applicant attributes only from submitted records.

## Phase boundary

The public homepage, anonymous application workflow, application management, structured assessment, selection decisions, and applicant outcome communications are implemented. This phase does not include acceptance confirmation, LMS account creation, cohort enrollment, mentor allocation, orientation, interviews, or module assignment. `maximumAdmissions` is a warning threshold requiring explicit decision-maker confirmation to exceed; it is not an automatic selection cutoff.
