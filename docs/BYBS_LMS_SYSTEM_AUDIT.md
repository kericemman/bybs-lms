# BYBS LMS 2.0: System Discovery and Technical Audit

**Audit date:** 2026-12-14
**Scope:** Repository and public LMS homepage inspection for Phase 0. No application source, database records, dependencies, deployment configuration, or existing documentation were changed.
**Evidence:** Source inspection; public homepage observed at `https://lms.buildyourbestself.org/`; repository build, PWA validation, and backend test commands run during this audit. Production database, VPS, email delivery, and integrations were not accessed.

## A. Executive Summary

The current LMS is a mature, operational learning platform composed of three separate React/Vite applications (Admin, Mentor, and Mentee), a shared component/helper package, and one Express/Mongoose API backed by MongoDB. The portals are deployed on separate subdomains but use the same backend, database, user collection, JWT issuer, and role model. Deployment configuration targets a Hostinger VPS, with GitHub Actions configured to deploy pushes to `main`.

The system already handles cohort setup and much of the fellowship delivery lifecycle: users, modules, sessions, learning resources, assignments, submissions, mentor reviews, attendance, discussions, bookings, reports, notifications, support, progress, and certificates. It is considerably more than a scaffold. The main upcoming gap is the transition from a public information/login gateway to an admissions funnel: public fellowship applications, draft/resume, applicant review, admissions decisions, and admission-to-cohort enrollment do not exist as a general-purpose workflow.

The public LMS homepage is currently a static, code-authored page in the Mentee SPA. Its copy, repeated portal calls to action, and Cohort 4 onboarding content are bundled with the application; it does not fetch page or cohort content from the API. The Cohort 4-specific text is now a public-content maintenance dependency. A legacy beta application subsystem exists, but its intake and acceptance are feature-flagged closed for normal production onboarding and its data model is specific to beta testing, not the intended fellowship application.

**Overall assessment:** Existing LMS workflows are broad and structurally reusable, but the platform is not yet application/admissions-ready. Public homepage modernization should avoid coupling prospective applicants to a mentee account. The application pipeline should store applicant records separately from portal users and create/activate an LMS account only after an explicit admissions decision.

### Verification Performed

- `npm run build`: all three portals built successfully. Vite reported JavaScript chunks above 500 kB minified for each portal, and Browserslist data was reported as six months old.
- `npm run test:pwa`: passed for Admin, Mentor, and Mentee output.
- `npm run test:backend`: 7 tests passed, 0 failed, and 17 database-dependent tests were skipped because `MongoMemoryServer` could not bind a local listener (`EPERM`). CI is configured to run the backend suite with a dedicated Mongo memory port; that CI run was not independently inspected during this audit.
- No live production credentials, MongoDB data, or email delivery were tested. Dependency advisory status was not verified against a remote npm advisory service.

## B. Architecture Overview

### Applications and entry points

| Area | Technology and entry point | Responsibility |
|---|---|---|
| Admin portal | React 18, Vite, React Router, Tailwind; `admins/src/main.jsx`, `admins/src/App.jsx` | Program operations, account and cohort administration, reporting, support, certificates, and system areas |
| Mentor portal | React 18, Vite, React Router, Tailwind; `mentors/src/main.jsx`, `mentors/src/App.jsx` | Assigned modules, teaching/session work, mentees, submissions, attendance, availability, bookings, reports, reminders, and communication |
| Mentee portal | React 18, Vite, React Router, Tailwind; `students/src/main.jsx`, `students/src/App.jsx` | Public gateway/login plus authenticated learning, submissions, progress, bookings, certificates, support, and communication |
| Shared package | Local workspace `shared/` | Common UI, layout, auth/session helpers, API client, rich-text editor, upload compression/validation, phone input, calendar helpers, PWA helpers, and accessibility utilities |
| API | Node.js ES modules, Express 4; `backend/src/server.js`, `backend/src/app.js` | Authentication, authorization, validation, business workflows, integrations, reminders, and static local-upload fallback |
| Database | MongoDB through Mongoose; connection in `backend/src/config/database.js` | Persistent user, cohort, learning, communication, progress, and audit records |

Each portal has its own build and origin. The configured production hostnames are the student LMS (`lms.buildyourbestself.org`), mentor portal (`mentor.lms.buildyourbestself.org`), admin portal (`admin.lms.buildyourbestself.org`), and API (`api.lms.buildyourbestself.org`). The Hostinger Nginx configuration serves each portal's `dist/` directory and proxies the API separately. The API runs as `bybs-lms-api` under systemd. The GitHub Actions workflow `.github/workflows/deploy-hostinger.yml` builds, validates PWA artifacts, runs backend tests, and then invokes `deploy/hostinger/deploy-latest.sh` on pushes to `main`.

**Relationship:** All three portals use one API and one MongoDB deployment. They are not three independent backends or databases. Each frontend stores its session on its own origin, so browser cookies/session state are not automatically shared between the portal subdomains. The API verifies the same JWT format and applies role-specific guards to each route group.

### Backend/API layout

`backend/src/routes/index.js` mounts route groups under `/api`:

| Mount | Main endpoint families |
|---|---|
| `/api/auth` | Login, current user, profile, profile image, password change, forgot/reset password |
| `/api/public` | Legacy beta application submission and public certificate verification |
| `/api/dashboards` | Admin, mentor, and mentee summaries |
| `/api/users` | Admin-managed user listing, create/update/remove, CSV import, welcome-email resend |
| `/api/cohorts` | Cohort CRUD and cohort ranking |
| `/api/assignments` | Admin/mentor assignment listing and mutation |
| `/api/admin` | Admin operations including modules, sessions, attendance, resources, discussions, bookings, reports, learner overview, certificates, support, announcements, beta records, and logs |
| `/api/mentor` | Mentor-specific learning, communication, attendance, scheduling, reporting, and review operations |
| `/api/student` | Mentee-specific learning, submission, progress, certificate, booking, support, notification, and search operations |

Routes are registered in `backend/src/routes/*.js`; controllers contain domain behavior, validators use Zod, Mongoose models define persistence, and reusable operations live in `backend/src/services/` and `backend/src/utils/`.

### Main data relationships

- `User` has one `role`, one optional `cohort`, and one optional primary `mentor`; the role enum is `student`, `mentor`, `admin`, `adminManager`, or `superAdmin`.
- `Cohort` has status and start/end dates plus mentor and student ObjectId arrays. These arrays are maintained alongside user references by admin user-management flows.
- `Module` belongs to a cohort and may have one assigned mentor and date range.
- `Session`, `Assignment`, and `Resource` belong to a cohort and may be linked to a module; sessions can also store Zoom/recording/slides URLs and attendance records.
- `Submission` links one student to one assignment, has a unique assignment/student index, supports written/file/link content, attempt history, review drafts, feedback, score, and workflow status.
- `Booking` joins student, mentor, optional availability slot, and a scheduled time. `MentorAvailability` stores recurring day/time slots.
- `Discussion`, `MentorQuestion`, `Reminder`, `Notification`, `Report`, `SupportTicket`, `Certificate`, and `SystemLog` record the communication and operations workflows.
- `BetaApplication` and `BetaFeedback` are separate beta-era records. There is no general `FellowshipApplication`, `Admission`, or `Alumni` model.

One user cannot be assigned to multiple cohorts or hold multiple roles in the current schema. Cohort arrays can associate multiple mentors to a cohort, but a user record has only one cohort reference; actual visibility is further constrained by route/service logic.

### Environment and deployment

Backend configuration is centralized in `backend/src/config/env.js`, loaded from `backend/.env`. It covers MongoDB, JWT, CORS client URLs, Cloudinary, email, upload limits, alerts, and reminder scheduling. Frontend API and cross-portal URLs are Vite environment variables. Example files document configuration names; secret values were not read into this report.

Production topology is a single Hostinger VPS with Nginx-served static portals and a systemd-managed API process. MongoDB is external/configured by URI. A local embedded MongoDB option exists for development/testing and is explicitly rejected in production. Cloudinary is the configured cloud media target, with local upload storage retained as a fallback. Background reminder schedulers start inside the API process, not as a separate worker service.

## C. Existing User Journeys

### Mentee

1. An admin or admin manager creates a mentee account through `/api/users` or student CSV import. Public self-registration is not present.
2. The account is assigned a role and optionally a cohort/primary mentor. Cohort synchronization attaches mentees to the selected cohort and its active mentors.
3. A temporary password is generated or supplied, hashed with bcrypt, and `passwordResetRequired` is set. Welcome-email delivery status is returned to Admin. The mentee must change the temporary password.
4. The mentee signs in at the student portal. The portal stores the JWT in origin-local `localStorage`, then checks `/api/auth/me`; the API reloads the user and role/status on protected requests.
5. The mentee accesses assigned cohort modules, sessions, published resources and assignments; submits written work, URLs, or files; views mentor feedback, progress, discussions, mentor questions, bookings, notifications, and support.
6. Issued certificates are viewable/downloadable through authenticated, student-owner-scoped endpoints; certificate verification is public and returns minimal identity/validity details.

### Mentor

1. A super admin or other permitted admin flow creates the mentor account and sends a temporary-credential welcome email.
2. The mentor is associated with a cohort; modules are assigned by an admin.
3. On login at the separate mentor origin, role guards grant mentor routes only.
4. The mentor views assigned modules/students, creates session work and assignments, reviews module-scoped submissions, records attendance, sets recurring availability, handles bookings, messages mentees, posts discussions/reminders, and submits reports.
5. An in-process scheduled job sends a preparation notification for upcoming sessions; email/portal delivery relies on configured notification/email services.

### Administrator

1. A super admin is provisioned by the seed script or permitted startup seed configuration. Admins/admin managers are created through protected user-management workflows; only a super admin can create/update/remove admin-level roles.
2. Admins manage cohorts, modules, sessions, users, resources, assignments, announcements, bookings, support, reports, and system controls. Admin managers have reduced route/UI permissions.
3. Admins inspect learner progress and can approve/issue/revoke certificates. In current code, progress-derived readiness is advisory for admin issuance; admin/super admin decisions are not blocked by that readiness flag.
4. Mutating admin operations are recorded in `SystemLog` by `auditAdminAction`.

### Applicant (future journey)

No general prospective fellowship applicant journey currently exists. The old beta intake is feature-flagged closed. No account is expected to exist for a prospective applicant in the intended new system; the architecture should preserve that separation until admission.

## D. Module Inventory

Status labels below mean **implemented in code and UI**, not independently verified against live production data. Individual email, Cloudinary, and live-VPS operations were not exercised in this audit.

| Module | Current implementation and references | Limitations / dependencies | Recommended 2.0 treatment |
|---|---|---|---|
| Public LMS homepage | `students/src/pages/PublicPage.jsx`; shared renderer `shared/src/components/PublicGatewayPage.jsx`; student root route `/` | Static content bundled into Mentee SPA; hard-coded Cohort 4 copy; repeated portal CTAs; no application status/content API; see section E | Retain as lightweight public gateway; redesign around prospective applicants + existing participants; make cohort/application state data-driven |
| Mentee dashboard | `students/src/pages/DashboardPage.jsx`; `/api/dashboards/student`, `/api/student/dashboard` | Depends on user cohort, modules, assignments, sessions, notifications, and progress records; no guest preview | Reuse role-specific dashboard and progress APIs; applicant should not receive this access before admission |
| Mentor dashboard | `mentors/src/pages/DashboardPage.jsx`; `/api/dashboards/mentor`, `/api/mentor/dashboard` | Depends on assigned cohort/modules and persisted teaching activity | Reuse after enrollment; connect cohort placement to mentor assignment only after admission |
| Administrator dashboard | `admins/src/pages/DashboardPage.jsx`; `/api/dashboards/admin` | Admin views aggregate operational records; certain surfaces are role-limited | Reuse admin shell and permissions for a dedicated applicant/admissions workspace |
| Users, roles, permissions | `User.js`, `userController.js`, `authController.js`, `middleware/auth.js`, `userRoutes.js`, portal AuthContexts | One role and one cohort per account; no applicant role; self-profile update does not provide email change; JWT resides in localStorage | Preserve server-side roles; introduce applicant records separately; decide invited-account lifecycle and whether 2.0 changes session storage/auth strategy |
| Orientation/onboarding | Temporary credentials, forced password change, public cohort onboarding copy, welcome/reset emails | No dedicated orientation checklist/module completion model or applicant onboarding progress | Add post-admission onboarding state/checklist only if program operations require it; link it to enrollment, not application draft |
| Cohorts | `Cohort.js`, `cohortController.js`, `cohortRoutes.js`, `admins/src/pages/CohortsPage.jsx`; `/api/cohorts` | Supports multiple cohort records and `draft/active/completed/archived`, dates and member arrays. No application open/close dates, capacity, public synopsis, eligibility, waitlist policy, or public cohort endpoint. One cohort per user. | Extend/configure cohort application metadata or introduce a related application-cycle model; avoid putting form submissions directly in cohort arrays |
| Modules/curriculum | `Module.js`, `admins/src/pages/ModulesPage.jsx`, `mentors/src/pages/ModulesPage.jsx`, `/api/admin/modules`, `/api/mentor/modules`, `/api/student/modules` | Module assigned to one mentor; no application curriculum preview/public curriculum endpoint | Reuse module/cohort/mentor relationships; expose only intentionally public overview content on the public site |
| Sessions and scheduling | `Session.js`, `admins/src/pages/SessionsPage.jsx`, mentor/student dashboards and session pages; admin/mentor/student session endpoints | Sessions are LMS records with scheduled time and optional URLs; rescheduling and reminder behavior depend on notifications and correct time-zone values | Reuse for admitted cohorts. Do not make session/calendar URLs publicly visible from prospective applicant pages |
| Attendance | Embedded attendance and audit arrays in `Session.js`; mentor and admin attendance routes/pages; progress service | Session-level records only; reports/progress depend on attendance being recorded accurately | Reuse as operational completion data; avoid treating attendance alone as admission/application data |
| Assignments and submissions | `Assignment.js`, `Submission.js`, assignment/student/mentor controllers; admin/mentor/student assignment routes/pages | Supports cohort/module assignment, deadlines, submissions as text/link/file, attempts, review, feedback and scores. Requires cohort, published work, and assigned module visibility | Reuse without schema duplication; ensure admitted mentee receives cohort and curriculum before assignment access |
| Resources and uploads | `Resource.js`, shared upload compression, upload middleware, `cloudinaryUploadService.js`, upload controller; admin/mentor/student upload/list APIs | Browser compression metadata is enforced by default; backend validates/decompresses; Cloudinary is used when configured, otherwise local fallback. Direct file URL privacy depends on storage/delivery configuration | Reuse upload pipeline; decide public/private access for application attachments separately; do not place application documents in general learning-resource storage |
| Assessment/review | Mentor submission-review routes and `mentorController.js`; review draft fields in `Submission.js` | Mentor authorization is module/cohort scoped; review lifecycle supports draft, needs revision, approval and scoring. Admin reporting relies on stored records | Reuse mentor review system; admissions decisions must be distinct from academic submission review |
| Discussions, announcements, reminders | `Discussion.js`, `Reminder.js`, `Notification.js`; mentor/student/admin routes; shared `DiscussionForum` and notification components | Audience rules and role-specific routes; announcement email sends real messages and cannot recall them; reminders are stored with delivery history | Reuse announcements after admission; application-specific communication should have its own audit/status lifecycle and only be visible to applicant/reviewer |
| Mentorship/bookings | `MentorAvailability.js`, `Booking.js`; mentor/student availability and booking routes/pages | Availability is recurring weekday/time rather than calendar-account sync; bookings are app records with status and meeting URL | Reuse post-admission. A prospective applicant should not book a mentor unless program explicitly allows it |
| Progress/reporting | `progressService.js`, `learnerOverviewController.js`, cohort ranking route and pages; mentor `Report.js` | Progress is computed from published/closed assignments, scored approved submissions, attendance, and punctuality. Mentor reports include narrative notes and admin review comments. Must not confuse progress measures with selection criteria. | Reuse for current mentees. Admissions scoring should be separately defined, permissioned, and auditable. Graduation readiness is informational for admin certificate actions in current code. |
| Graduation/certificates | `Certificate.js`, `certificateController.js`, `certificateService.js`; admin `/api/admin/certificates...`, student issued-certificate endpoints, public `/api/public/certificates/:code` | Admin can approve/issue/revoke; public verification is intentionally minimal. Certificates are unique per student, currently not explicitly unique per cohort. No alumni lifecycle beyond user status and certificate record. | Reuse certificate verification/issuance after cohort completion; define alumni status/benefits as a separate product decision |
| Support | `SupportTicket.js`, student and admin support routes/pages | Mentee creates/replies; admin views context, assigns, changes status and responds. Not an admissions support inbox | Reuse for enrolled users; decide whether applicants can contact admissions and if so create a segregated public inquiry channel |
| Beta applications/feedback | `BetaApplication.js`, `BetaFeedback.js`, `betaApplicationController.js`, admin beta pages, `/api/public/beta-applications`, `/api/admin/beta-applications`, `/api/admin/beta-feedback` | Beta feature flag closes public intake; model fields and account-creation/email behavior are test-specific. Not a multi-stage fellowship application, no saved drafts, no eligibility rules or cohort intake configuration | Keep as historical beta functionality; do not reuse its records as the canonical fellowship application store without a migration/privacy decision |
| Alumni | No dedicated alumni model, route, or portal workflow found | Completed student status and issued certificate do not create an alumni directory, consented profile, community, events, or alumni communication preferences | Treat as out of scope until an alumni lifecycle and data-consent model are agreed |

### Existing implementations useful for reuse

- The shared portal shell, forms, rich-text utilities, validation patterns, pagination, audit logs, alerts, and email templates.
- The admin user/cohort workflow that can convert an admitted applicant into an LMS mentee or mentor.
- Cohort/module/session/assignment/resource models for actual fellowship delivery.
- Existing notification/email delivery-status tracking and one-time reset-token pattern.
- Existing `BetaApplication` review mechanics as a UI/controller reference only, not as the new application data model.

## E. Public Homepage Assessment

### Current structure and behavior

The live page observed at `lms.buildyourbestself.org` is rendered by the student portal root and `PublicGatewayPage`. Its main content sections are:

1. **Fixed header/navigation:** About, Portals, Cohort 4, main BYBS website, install-app control when supported, mentee login, mentor login, and a Cohort 4 access CTA. A compact menu is rendered for smaller breakpoints.
2. **Hero:** BYBS branding, “Inspire. Heal. Evolve.”, “Learning Management System”, short product explanation, main-site link, mentee/mentor logins, and a brief description for mentees, mentors, and program teams.
3. **About BYBS:** Personal-growth and mentorship statement plus Inspire, Heal, and Evolve content blocks.
4. **Why the LMS exists:** Access, Participate, Connect, and Grow explanation.
5. **Portal access:** Mentee and mentor workspace links.
6. **Learning/accountability:** Repeats role-specific platform benefits for mentees, mentors, and BYBS staff.
7. **Cohort 4 onboarding:** Hard-coded cohort instructions for existing accounts and duplicated login links.
8. **Help and footer:** Directs support/access problems to platform support or the main website; footer repeats links and credits TDAG.

The homepage copy and links are static React props/constants, not API- or CMS-backed. Main website and portal links are Vite environment variables with source fallbacks. The page has no current public application form or general cohort discovery API. The root, login, forgot/reset password, certificate verification, and hidden `/admin-access` redirect routes exist in the Mentee SPA; the admin redirect is not a security boundary, and backend admin authorization remains authoritative.

### Branding, responsive behavior, and accessibility

- Shared BYBS palette is defined in `shared/src/styles/theme.css` and portal Tailwind configs: deep blue, navy, rose, gold, pale blue, blush, white, and neutral gray.
- Typography in the student portal is Manrope/Inter for body text and Instrument Serif for display headings. Fonts load from Google Fonts, so font availability depends on external network access; system fallbacks exist.
- The public component uses responsive Tailwind breakpoints, a mobile menu button with `aria-label`/`aria-expanded`, semantic navigation/sections/headings, and alternative text for branding. Source indicates responsive intent; a full viewport-by-viewport accessibility and visual regression assessment was not performed as part of this repository audit.
- Color contrast, keyboard traversal through all sections, screen-reader behavior, and reduced-motion behavior were not formally measured.
- The Mentee portal is an installable PWA. Its service worker precaches static app assets/icons/offline page and explicitly avoids API responses and `/uploads/`. PWA build validation passed.

### Retain, remove, consolidate, redesign

| Action | Recommendation |
|---|---|
| Retain | BYBS identity, concise “Inspire, Heal, Evolve” framing, direct mentee/mentor login, main BYBS website link, installable-app affordance, and a minimal support/footer area |
| Remove | Public copy that implies Cohort 4 is the only/current route forever; repetitive explanations that restate all portal features in hero, accountability, and cohort sections; any public details that belong in the main BYBS website |
| Consolidate | Keep one concise “What BYBS is” description and one “What the LMS is for” explanation; use one clear portal access area for existing participants |
| Redesign later | Make audience split explicit: prospective applicants get an application CTA/status; existing participants get sign-in. Render application-open/closed state and active intake label from a controlled source, not a hard-coded cohort string. Keep the page modern, accessible, responsive, and focused rather than duplicating the main website |

## F. Application Integration Readiness

### What exists

The codebase has a bounded beta intake prototype:

- Public `POST /api/public/beta-applications`, rate-limited and Zod-validated.
- `BetaApplication` model with applicant type, name/email/phone/location, experience level, availability, motivation, source, consent, status, admin notes, and acceptance-email/account-delivery state.
- Admin list/review/update/accept/resend-email routes and a beta feedback section.
- A feature flag (`BETA_FEATURES_ENABLED`) closes intake and acceptance for production operation. The main public homepage does not link to beta intake.

This is not sufficient for the four-stage fellowship form. It has one name field, a single motivation field, basic experience/availability, and no applicant drafts, age range, city/professional profile, current stage of life, explicit goals/challenges/community contribution, focus-area collection, availability choices, multi-step review snapshot, application-cycle association, admissions decision audit history, or cohort enrollment transaction. Acceptance can prepare a student/mentor user and send portal credentials, which is a different behavior from a private application awaiting admission.

### Reusable infrastructure

- Zod validators, API error handling, rate limiting, rich-text/plain-text sanitization, database pagination, admin role guards, admin audit logging, email sending/status records, and user welcome-email services.
- Admin application review UI patterns and existing user/cohort creation operations.
- Existing user creation can assign the admitted person a role and cohort and synchronize cohort member lists/mentor relationships.
- Cohort and module delivery records can supply the post-admission LMS experience.

### Additional infrastructure recommended

1. **Application-cycle/cohort configuration:** open/close timestamps, timezone, public display copy, application status, and optionally eligibility/capacity. Do not overload `Cohort.status` with all application state.
2. **Dedicated application model:** application-cycle/cohort reference, structured fields for each stage, draft/submitted status, versioned consent text/timestamp, submission receipt, reviewer assignment, decision history, and timestamps. Keep it separate from `User` until admission.
3. **Draft security:** decide whether drafts are authenticated (account/invite), email-magic-link based, or session-based. Define expiration, resume verification, rate limits, and duplicate/reapplication policy.
4. **Admission workflow:** reviewer notes, request-more-information, shortlist/interview/waitlist/accept/reject states, decision audit, notification/email state, and idempotent account creation on a confirmed admission.
5. **Enrollment handoff:** accepted applicant -> admin confirms a cohort -> user is created/linked with correct student role, cohort, mentors, welcome/invite flow, and onboarding state. This should be recoverable if email delivery fails.
6. **Privacy/data governance:** application-specific access policies, PII minimization, retention/deletion policy, export controls, consent language/versioning, and audit access. Avoid storing sensitive application attachments in public-resource URLs.
7. **Public integration:** a small public endpoint to return only safe cohort/application availability metadata. Never expose applicant records or internal admission counts unintentionally.

## G. Risks and Outstanding Decisions

### Prioritized technical risks

| Priority | Finding | Evidence / implication |
|---|---|---|
| High | Applicant and LMS account lifecycle are not separated by a current fellowship application domain model | `BetaApplication` is beta-specific; `User` is created for accepted beta testers. A new admissions workflow should not create login access merely when an application is submitted |
| High | Uploaded assets may be directly addressable | Cloudinary returns secure delivery URLs; the local fallback is served via unauthenticated `express.static('/uploads')`. Confirm whether learning files are intended to be public-by-link. Application documents and confidential materials require private/signed delivery before use |
| High | Browser sessions use localStorage | `shared/src/lib/portalSession.js` stores bearer JWTs in localStorage on each portal origin. This is simple and origin-separated but accessible to injected script; preserve/strengthen XSS controls and consider the 2.0 session model deliberately |
| Medium | Admin audit logs can retain more request-body data than secrets | `auditAdminAction` redacts password/token-like key names, but stores sanitized mutation bodies in `SystemLog.metadata`; names, emails, phones, report text, and announcement content may be retained. Define retention and minimize sensitive fields for application/admissions records |
| Medium | Rate limits are process-local | The rate-limit middleware is in-memory. Appropriate for current single-process/single-VPS design, but not a reliable global limit across multiple API instances without a shared store |
| Medium | Background jobs run inside the API process | Jobs start on API bootstrap; duplicate notification protection uses database dedupe keys. Multi-instance scheduling and operational ownership should be revisited if the API is scaled horizontally |
| Medium | Public page and application state are hard-coded/static | Cohort 4 copy and login destinations can become stale without a build/release. Application open/closed state needs a single authoritative source |
| Medium | Large frontend chunks and stale Browserslist metadata | Current build reports ~1.0–1.1 MB minified portal JS chunks, and old caniuse-lite data. Builds succeed, but mobile performance/data use and dependency freshness merit a later targeted pass |
| Medium | Backend integration coverage is not locally complete | 17 DB-backed tests skipped because local Mongo listener is restricted; this audit cannot confirm those test behaviors locally. CI has a Mongo-memory test step but its latest run was not checked |
| Medium | Dependency advisory scan not verified | No remote package advisory result is included here; run an online `npm audit` or equivalent in CI before production release |
| Low/Medium | No formal frontend unit/visual/accessibility suite surfaced in workspace scripts | There is a Playwright dependency in Admin but no root/portal test command for front-end workflows; PWA validation covers generated assets, not UX/accessibility journeys |
| Low/Medium | Admin 2FA is not present in current account flow | Existing security documentation also lists this as recommended hardening; consider before expanding the public admissions/admin data surface |

### Business/product decisions needed before Phase 1 implementation

- Is the new application for mentees only, or does it include mentor applications as a separate intake?
- Which cohort/cycle owns an application, and can multiple application windows be open concurrently?
- Who can open/close applications, set deadlines, eligibility, capacity, and public cohort copy?
- What timezone governs application open/close instants and deadline display?
- Which exact fields are required, optional, sensitive, or conditional? What does “age range” mean, and are minors eligible? What consent/guardian process is required if so?
- Are applicants allowed to save a draft? How do they securely resume it? Can they edit after submission or reapply after rejection/waitlist?
- What stages and decisions do reviewers use? Is interview/clarification required? Who can see reviewer notes?
- What communication is sent at submission, shortlist, clarification, waitlist, acceptance, and rejection? What happens when email fails?
- Does admission auto-create an LMS account, or does an administrator confirm cohort placement first?
- What is the retention period and deletion/export policy for unsuccessful applicants?
- What content belongs on `lms.buildyourbestself.org` versus the main BYBS website?

## H. Recommended Implementation Sequence

1. **Phase 0 (this report):** establish architecture, module boundaries, public homepage behavior, admissions gap, risks, and unresolved policy decisions.
2. **Phase 1: Public homepage modernization:** keep the route in the Mentee SPA initially unless hosting/product architecture calls for a separate site. Reduce duplicate copy; distinguish prospective applicants from existing participants; keep login paths; make intake state dynamic/configurable; ensure accessibility, responsive layouts, performance, and PWA behavior. Do not expose applicant data.
3. **Phase 2: Application-cycle configuration and public availability API:** establish source of truth for cohort/cycle, deadlines/timezone, open/closed state, and safe public copy before building the form.
4. **Phase 3: Application submission and secure drafts:** implement a dedicated model/validator/API, multi-step form, consent versioning, validation, rate limits, anti-automation strategy, draft/resume mechanics, duplicate/reapply policy, and privacy controls.
5. **Phase 4: Admin admissions workspace:** search/filter/assign reviewers, decision history, clarification, waitlist/accept/reject actions, audit logs, and delivery state. Restrict access by the agreed admin roles and avoid exposing records through generic user/list endpoints.
6. **Phase 5: Admission-to-cohort enrollment:** convert accepted applicants into mentees only after cohort placement is confirmed; create account/invitation idempotently, assign mentors/modules as agreed, communicate access, and record onboarding status.
7. **Phase 6: End-to-end QA and release readiness:** test public and admin journeys, role isolation, application abuse/rate limits, email failures/retries, timezone boundaries, resume links, mobile/accessibility, data retention, Cloudinary/private file access, backups, CI security scanning, and live staging before enabling an application window.

## Source Map

- Public frontend: `students/src/pages/PublicPage.jsx`, `shared/src/components/PublicGatewayPage.jsx`, `students/src/App.jsx`
- Portal entry/routing: `admins/src/main.jsx`, `admins/src/App.jsx`, `mentors/src/main.jsx`, `mentors/src/App.jsx`, `students/src/main.jsx`, `students/src/App.jsx`
- Shared frontend: `shared/src/components/`, `shared/src/lib/`, `shared/src/hooks/`
- API setup/security: `backend/src/server.js`, `backend/src/app.js`, `backend/src/routes/index.js`, `backend/src/middleware/auth.js`, `backend/src/middleware/validate.js`, `backend/src/middleware/upload.js`
- Models: `backend/src/models/`
- Authentication/account lifecycle: `backend/src/controllers/authController.js`, `backend/src/controllers/userController.js`, `backend/src/services/userWelcomeEmailService.js`, `backend/src/services/passwordResetEmailService.js`
- Beta intake reference: `backend/src/models/BetaApplication.js`, `backend/src/controllers/betaApplicationController.js`, `backend/src/validators/betaApplicationSchemas.js`, `admins/src/pages/BetaApplicationsPage.jsx`
- Progress/certificates: `backend/src/services/progressService.js`, `backend/src/controllers/learnerOverviewController.js`, `backend/src/controllers/certificateController.js`, `backend/src/services/certificateService.js`
- Integrations: `backend/src/services/emailService.js`, `backend/src/services/cloudinaryUploadService.js`, `backend/src/services/sessionReminderService.js`, `backend/src/services/assignmentReminderService.js`, `shared/src/lib/calendar.js`
- Deployment: `.github/workflows/deploy-hostinger.yml`, `deploy/hostinger/deploy-latest.sh`, `deploy/hostinger/nginx/bybs-lms-staging.conf`, `deploy/hostinger/systemd/bybs-lms-api.service`

---

**Phase 0 complete.** This document records findings and recommendations only. No application implementation or deployment was performed.
