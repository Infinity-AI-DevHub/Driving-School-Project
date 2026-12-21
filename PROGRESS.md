# Progress and decision log

Append a dated entry for every project prompt, including investigations. Summarize all actionable instructions, record each change and decision with its rationale, and include verification, blockers and implementation status. Keep earlier entries intact and redact sensitive data.

## 2026-11-28 — Source review

- Prompt: Read the two attached PDFs and distinguish their contents from the user's request.
- Reviewed the 20 November PID and 24 November Ruwansiri scope and payment plan. Identified explicit scope differences around WegaGPS, online payments, branch transfers and detailed financial reporting. No application files changed during the review.

## 2026-11-28 — Infrastructure foundation

- Prompt: Start the infrastructure using Next.js, NestJS and MySQL with realtime handling. Create the root folder structure before code. Document the full project idea in README, architecture, progress, agent instructions and related Markdown. Keep ongoing prompt, change, decision and verification history in this file. Configure OpenAI, Codex, Cursor and Claude guidance and set senior engineering, architecture, quality and security expectations.
- Inspected the root and found existing document outputs and no Git repository. Created application, infrastructure, documentation and tool guidance directories before writing source. Kept the document outputs intact.
- Wrote the root guidance and project scope, architecture and security documents before source code. Captured differences between the proposals as client decisions.
- Chose a TypeScript npm workspace and a modular monolith so the team can develop and run the frontend and API independently while keeping release coordination simple. Chose MySQL for durable records, Socket.IO over WebSocket for live delivery and the Redis adapter for horizontal fan-out. Deferred domain migrations and provider integrations until their first use cases.
- Added AGENTS.md, OpenAI and Codex guidance in their respective folders, an always-applied Cursor project rule and Claude root imports and rules. Kept shared engineering instructions in AGENTS.md to avoid maintaining separate policy versions.
- Created the root npm workspace, Node 24 setting, shared ESLint configuration, ignore rules and GitHub Actions lint/build/type-check workflow. Chose Node 24 as the project runtime and used the installed nvm distribution after the Homebrew Node path failed to load a shared library.
- Added Next.js App Router layout, home page and a small infrastructure status view. The view probes HTTP readiness and opens a WebSocket connection, then disposes of both on unmount. Local dev binds to localhost.
- Added NestJS bootstrap, validated environment, HTTP security headers, configured origin policy, shutdown hooks, MySQL connection pool, Redis publisher/subscriber and Socket.IO adapter. Kept the only realtime event payload-free and restricted browser connections to the configured web origin.
- Added versioned HTTP liveness and readiness endpoints. Readiness uses bounded checks for both services, returns 503 on dependency failure and keeps connection details out of the response. Redis starts before the API listens and retries connections after runtime outages.
- Added example environment files and Compose services with loopback ports, MySQL persistent storage and health checks. Docker daemon was unavailable and Compose is installed as a standalone command. Validated the Compose configuration with that command and prepared isolated native MySQL and Redis for runtime verification.
- Generated the npm lockfile. Corrected the Socket.IO options typing after the first explicit TypeScript compile and set the Next ESLint root to its workspace. Retained ESLint 9 because the Next.js preset's React, accessibility and import lint plugins currently require it. An ESLint 10 upgrade attempt hit peer dependency resolution and was reverted.
- Ran the isolated smoke check with MySQL 8.4.11 and Redis 8.6.1. Verified HTTP 200 for liveness and readiness, loaded the Next.js home page, received the infrastructure event from the configured origin and observed an untrusted origin being rejected. Stopped Redis and verified readiness returned HTTP 503 while liveness remained HTTP 200. Shut down isolated processes and removed the temporary service data.
- Documented the recommended engineering delivery order. Identity and branch access, the initial migration, and registration are the next build slice. Domain data, auth, payments, SMS/email and WegaGPS integration remain pending. No production deployment was performed.
- Retained Next.js's development-generated web agent guidance and TypeScript setting. Added an explicit reference to the root instructions in the web agent file so framework-specific guidance inherits the project rules.
- Final verification on Node 24.22.2: a clean `npm ci`, `npm run check` (lint, both builds and both TypeScript checks), and `npm audit --audit-level=moderate` passed. npm reported zero vulnerabilities and an ESLint 9 support deprecation. Compose syntax passed, but container startup was not verified because the Docker daemon was unavailable. GitHub Actions was configured locally and has not run remotely.

## 2026-11-29 — Mobile-first learner interfaces

- Prompt: Start application development with the interfaces first. Use the four attached reference images for inspiration and prioritize an app-like experience on mobile, where most users will access the platform.
- Chose the learner portal as the first interface slice to match the registration and student portal milestone. Drew on the references for bottom tabs, focused lesson cards, a clear training agenda and progress indicators. Used an original visual identity and original learner-car artwork.
- Kept sample content and interactions in the frontend while identity, registration, scheduling and domain APIs are pending. Moved infrastructure diagnostics to a dedicated route.
- Replaced the infrastructure landing screen with the learner dashboard and added routes for lesson details and completed/upcoming filters, a three-question theory sample with scoring and explanations, training milestones and skill assessments, and profile, document statuses and payment balance. Added an in-app notification dialog. The sample review quiz is distinct from the full practice exam whose access ends after the official pass.
- Built a shared responsive layout with safe-area-aware phone tabs and sticky header, a desktop sidebar, keyboard focus styling, labelled progress indicators and direct links to lesson details and payment information. Used locally bundled DM Sans and Lucide icons. Kept browser interactions in learner feature components and recorded the routing and sample data boundary in README and ARCHITECTURE.
- Generated the original hero artwork with the built-in image generator and compressed it to an 82 KB WebP at `apps/web/public/learner-car.webp`. Art direction: isolated studio render of a light lavender learner hatchback facing left in a three-quarter view, with a roof placard and orange cone on transparency, without logos or text.
- The first build encountered stale Next.js development route types from before the layout move. Stopped the dev process, removed the generated dev type cache and verified that `npm run check` passed. Browser checks against the production build covered desktop at 1440 px, phone at 390 px and overflow at 320 px. Verified navigation, notifications, lesson details and filters, quiz results and retry, progress, payment navigation, diagnostics rendering and a 404 on unknown routes. Reviewed phone and desktop screenshots.
- Remaining work includes the instructor and office interfaces, authenticated domain APIs, real booking and exam workflows, payments and Sinhala and Tamil interface translations. The learner preview uses English and fictional fixtures only.

## 2026-11-30 — Next development step

- Prompt: Identify what comes next after the mobile-first learner portal preview.
- Checked the preview status against the first delivery milestone. Proposed starting with the branch office learner registration interface, then connecting registration, sign-in and the learner portal through MySQL-backed APIs and branch-scoped permissions. Instructor and vehicle registration complete that milestone's registration scope.
- Planning and log update only. No application changes.

## 2026-11-30 — Branch front-desk trainee application

- Prompt: Collect all details shown on the photographed trainee application from the learner, with the branch front-desk officer filling in the form.
- Confirmed that registration is office-led. Updated the scope with all labelled paper fields, including referral, identity dates, employment, existing licence and the out-of-district workplace details, plus the signed declaration and vehicle-class acknowledgement.
- Implemented a responsive /office/registration preview in a separate staff route. It calculates age on the registration date, reveals the applicable licence and out-of-district fields, and checks form completeness locally. Recorded the learner’s signature as a staff confirmation of the signed paper rather than a typed substitute. The preview takes an existing registration reference when available and collects no uploads or payments.
- The preview does not send or retain submitted information. Staff sign-in, branch permissions, server-issued references, MySQL persistence and signed-file handling remain pending. Required marks in this preview are provisional and can be refined with the branch.
- Verified lint, both builds and TypeScript checks. In Chrome at phone and desktop widths, confirmed required-field checks, age on the registration date, conditional sections and the review dialog. Confirmed that checking a fictional application sent no form data over the network. Preview served on local port 3108.

## 2026-11-30 — Trainee application sex options

- Prompt: Add Other, Custom and a decline-to-answer option to the Sex field.
- Added Other, Custom and Prefer not to say to the branch trainee form and documented the options. Custom reveals a required text field. Other and Prefer not to say need no follow-up.
- Lint, builds, TypeScript and diff checks passed. Restarted the preview on port 3108 and verified in Chrome that all three new options are selectable and only Custom requires a text entry.

- Follow-up prompt: Asked whether instructor, front-desk officer, main office and owner accounts were created. Checked application routes and API modules. The front-desk registration screen is a preview, and none of the four account types has been implemented. No application changes.

## Staff access planning

- Prompt: Explain the proposed access levels and abilities for instructor, front-desk officer, main office and owner accounts.
- Mapped instructor access to assigned lessons and learners, front desk access to assigned branches, main office access to authorized cross-branch operations, and owner access to school-wide oversight and permission administration. Recommended explicit finance approvals, restricted access to sensitive documents and audit trails. This is a permissions proposal. No application changes.

## 2026-11-30 — Staff responsibilities and vehicle checkout

- Prompt: Require a QR scan before anyone takes a car, with purpose selection, learner selection for teaching, and notes and receipt evidence for maintenance, repair, fuel or other use. Front desk registers learners, issues student cards and records vehicle departures. Main office receives learner details and handles DMT, exams and related work. Owner can create records and accounts, perform all staff workflows and oversee every branch.
- Documented role responsibilities and the branch key handover in the scope. Recorded that the QR gate applies to the owner as well. Added a proposed receipt timing rule for receipts issued during a trip and documented server-side scan validation, checkout concurrency and private attachment handling.
- Reviewed scope and architecture changes and ran a whitespace diff check. Documentation only. Implementation depends on authenticated staff roles, branch and fleet records, lesson data and private file storage.

## 2026-11-30 — Staff identity and branch administration

- Prompt: Continue implementing the driving school application after confirming the staff responsibilities and QR checkout rules.
- Chose staff identity and branch scoping as the first implementation dependency for front-desk, main office and fleet workflows. Added the first versioned MySQL migration, a locked migration runner, and a terminal-only first-owner setup with password input through stdin. Added branches, four staff roles, branch assignments, expiring sessions and creation audit records.
- Added NestJS staff login, logout, identity and branch endpoints and owner-only branch and account creation and listing. Used Argon2id, hashed session tokens, origin checks, credentialed CORS and Redis login limits. Required HTTPS web origins except loopback development. Owner and branch/account creation record their actor and target.
- Added a responsive /staff portal with sign-in, assigned-branch display and owner controls to create branches and all four account types. The front desk and owner can open the existing fictional registration preview. Updated README setup, architecture and security guidance.
- Pending: account lifecycle controls, live student registration, student cards, DMT workflows and QR checkout with receipt uploads. No production accounts or deployment were created.
- Verified lint, both builds and type checks, dependency audit (zero vulnerabilities), and whitespace checks. Used disposable native MySQL and Redis to verify migration reruns, rejection of repeat owner initialization, mobile owner sign-in and branch/instructor creation, creation and sign-in for all four roles, branch isolation, anonymous and cross-origin rejection, sign-out revocation and login rate limiting. The first smoke run reused the initial owner's email when creating a second owner and correctly got a conflict. Corrected the fixture and reran successfully.
- Added the repeatable `test:staff` suite and documented the required disposable instructor fixture. Both access tests passed against the live local API. Shut down the test services and removed their isolated data.

## 2026-12-01 — Branch registration and student-card issuance

- Prompt: Continue implementing the driving school application after completing the staff identity and branch administration foundation.
- Chose the front-desk registration and card workflow as the next usable slice. Added MySQL migration 002, validation for the photographed application fields, branch-scoped submission and paged summary endpoints, generated RS references, staff attribution, idempotent submission retries, and atomic first card issuance. Front desk and owners can write. Main office can review assigned branches. Instructors have no registration access.
- Replaced the public form preview with a signed-in registration workspace. Reused the fields, conditional sections and age calculation, and added save feedback, an existing paper reference field, registration history, card issuance and a print layout. Reused staff cookie and origin checks in NestJS and shared API request handling in Next.js.
- Added repeatable API tests for unauthorized and cross-branch attempts, conditional validation, concurrent retries and main office read-only access. Updated setup and architecture documentation.
- Pending: signed form files, training packages and deposits, full DMT handoff, student account activation and learner portal card access, and QR vehicle checkout. No deployment or real learner data.
- Verification passed: lint, both builds, both type checks and whitespace check. Applied migrations twice against disposable MySQL and ran staff and registration integration tests. In mobile Chrome, signed in as front desk, saved a fictional learner, issued a card, verified the print layout and reopened the issued card after reload. Shut down local test services and removed their isolated data.

## Student card print reference

- Prompt: Supplied the photo of the actual Ruwansiri student card after the elementary printable card was implemented.
- Adapted the printable card to the reference, including the ruled class codes, payment and exam slots, SM/MT/ reference, L-permit reminder, retest and signature lines. Chose the existing generated registration reference for membership number and registration date for the card date. Used the school name and branch header. Official logo, branch contact block and physical print dimensions are unconfirmed.
- Added a separate no-store API for issued card details using existing authentication and branch scopes. It returns address, telephone and NIC for the specific card, with those fields omitted from registration summaries. Payment, exam, and signature lines are manual. Updated the scope and usage notes.
- Verification passed: workspace lint, builds and type checks, staff and registration integration tests on disposable MySQL and Redis, and Chrome issuance, print view and reload. Verified authentication, branch restrictions, rejection before issuance, and omission of private fields from registration summaries. No physical print test was performed.

## 2026-12-01 — DMT exam records and card dates

- Prompt: Continue implementing after adapting the printable student card to the photographed reference.
- Chose the main office DMT exam workflow as the next slice. Added migration 003 and branch-scoped API actions for written and practical exam dates and results, SM/MT reference, learner’s permit receipt date and next retest date. Main office staff can manage records in assigned branches and owners can manage any branch. The DMT record is available before card issuance.
- Added append-only revisions with actor and timestamp, serialized writes and stale-revision checks. Identical request retries return the saved revision. Added a responsive DMT editor in the branch register. Staff can add or remove attempts and select an outcome.
- The issued card now pulls the latest reference and retest date and up to three chronological dates for each exam type. Cancelled attempts remain visible in the DMT record and are excluded from printing. Front desk can retrieve the date projection through the issued card. Updated README and architecture.
- Pending: DMT communications, external submissions, exam notifications and learner portal synchronization. Continued manual entries for payments and principal signature on the card. No production deployment.
- Verification passed: lint, both builds and type checks, and diff whitespace check. Applied migration 003 and verified access restrictions, invalid and stale updates, safe retry and printable date projection on disposable MySQL and Redis. In mobile Chrome, signed in as main office, added a written exam result and reopened the issued card to verify the date and reference. The existing front-desk registration, issue, print-view and reload checks also passed.

## 2026-12-01 — Text.lk SMS and payment placeholders

- Prompt: Integrate an SMS gateway using the supplied Text.lk endpoint details and token placeholder. Leave placeholders for the payment gateway.
- Verified the provider’s v3 request and response contract. Implemented a server-side Bearer-token adapter with Sri Lankan mobile normalization, timeout and response handling. Kept SMS disabled by default and required a real token and approved sender ID before enabling it.
- Added migration 004, a branch-scoped main office/owner action for explicitly sending a saved DMT exam or retest date, and a confirmation control in the editor. Added per-staff rate limits and durable duplicate prevention. Stored the provider reference and request outcome without putting the token, phone or message into the dispatch log. Provider acceptance is displayed separately from delivery. Ambiguous requests are retained and never blindly retried.
- Added a disabled payment provider setting and checkout availability endpoint. Updated the learner payment preview, README and architecture. Checkout, payment webhooks, delivery receipts and automated SMS remain pending.
- Verified workspace lint, builds and TypeScript checks, three Text.lk unit tests, and the staff and registration suites against disposable MySQL and Redis. Applied migration 004. Verified disabled payments, disabled SMS and branch/role enforcement. In the enabled test, intercepted the Text.lk request and confirmed concurrent submissions and retry produced exactly one provider call. Chrome verified the disabled SMS state and existing registration, DMT and card workflows. No live SMS, payment or deployment.

## 2026-12-01 — Persistent local staff test accounts

- Prompt: Create actual user accounts for each role to test the application. Follow-up: use the supplied local MySQL instance and the ruwansiri database on port 8889.
- Docker was unavailable. Started password-protected, loopback-only native Redis. After the follow-up, switched from a temporary native MySQL instance to the specified local MySQL instance. Created the requested database because it was absent, applied migrations 001–004, and removed the unused temporary MySQL data after shutting down that instance.
- Initialized the local owner and created one main office employee, one front-desk officer and one instructor via the owner API. Assigned the three branch roles to Test Branch. Stored generated passwords in a private local file outside version control and connection settings in ignored environment files. SMS and payments remain disabled.
- Verified one persistent account for each of the four staff roles in MySQL, confirmed role and branch access and owner-only account administration through the API, and tested sign-in and sign-out for all four in mobile-width Chrome. The first browser locator was ambiguous for the owner name and was narrowed before the successful rerun. Left the local app running on port 3000. Learner authentication remains pending. No production accounts or external messages.

## 2026-12-01 — Student portal and local login

- Prompt: Asked about the student portal after four staff-role test accounts were created. Added a real local student sign-in and account for the same testing pass.
- Added migration 005, separate student accounts and sessions, mobile/password sign-in, self-only enrolment lookup and sign-out. Reused hashing, login rate limits and cookie/origin controls. Added a loopback test-account command tied to fictional registrations. Added the /student UI and links from the demo dashboard and staff sign-in page.
- Applied the migration to the active local database, registered a fictional Test Student at Test Branch, issued its test card and provisioned its account. Stored its generated password in a private local file outside version control. No external notifications.
- Student sign-in shows registration details and card issuance status. The existing demo dashboard remains separate. Production activation and recovery, the digital card and live lesson, exam and payment views remain pending.
- Verified lint, builds, TypeScript and the student API access test against local MySQL and Redis. In mobile Chrome, followed Student sign-in from the staff page, signed in, confirmed the saved registration and issued card status, refreshed and signed out. Verified staff and student sessions cannot authorize each other's endpoints.

## 2026-12-01 — Restore the designed student experience

- Prompt: Asked where the designed interfaces and discussed features were after sign-in opened a simplified enrolment screen.
- Reconnected signed-in students to the existing responsive learner shell, hero artwork, quick actions and Home, Lessons, Theory, Progress and Profile tabs. The same dashboard layout now uses their actual registration details. Added self-scoped written and practical exam results, retest date and issued student card. Kept the sample dashboard accessible at the home route and showed empty states for unfinished lesson scheduling and payments.
- Verified the local test student's saved data and added a fictional written exam appointment if its test record was empty. No SMS was sent.

## 2026-12-01 — One sign-in for all accounts

- Prompt: Staff and students must use one login page.
- Built /login with email-or-mobile and password fields and shared branding. Staff email routes to the staff workspace and student mobile routes to the designed student dashboard. Removed the separate forms. The staff and student session security boundaries remain independent. Updated the documentation and private local test-login links.
- Pending workflows include real practical lesson booking and tracking, the full practice exam, production activation, online payments and QR vehicle checkout.
- Workspace lint, builds and TypeScript passed. Tested the shared entry in mobile Chrome for a real local student and main office account, all five learner tabs, stored written exam data and issued card, profile refresh and sign-out. Student API tests confirmed anonymous denial, cookie separation and own-card access. Disabled the development indicator after finding it overlapped the mobile Home tab.

## 2026-12-01 — Shared sign-in visual redesign

- Prompt: Improve the shared login UI and make it professional.
- Refined the desktop split layout and mobile layout using the existing Ruwansiri palette and learner-car artwork. Added clearly labelled fields, focus states, password visibility, inline error feedback and a branch support hint. Moved login styles into their own route stylesheet. The existing shared email-or-mobile routing remains in use.
- Verified lint, builds and TypeScript. In Chrome at 1440, 390 and 320 px checked the layout for overflow and reviewed desktop and mobile screenshots. Verified password visibility, error feedback, staff and student sign-in and sign-out with local test accounts.

## 2026-12-01 — Admin portal backlog review

- Prompt: Identify what remains to be built in the admin portal.
- Reviewed current staff, registration, DMT, messaging and payment routes against the documented responsibilities. Recommended a role-based admin dashboard, then vehicle registration and QR handover, followed by training operations, account lifecycle controls, documents and finance. Confirmed which actions currently run and which integrations remain pending. Planning only.
- Corrected a stale README statement about learner digital-card access. The signed-in student portal already supports it. Teaching checkout will need usable learner lesson assignments before its booking requirement can be enforced. No application changes.

## 2026-12-01 — Vehicle registration, maintenance and fuel

- Prompt: Add vehicle registration, maintenance tracking, fuel tracking and associated fleet features to the admin portal.
- Added migration 006 and branch-scoped fleet endpoints for the vehicle register, maintenance/repair scheduling and status changes, and fuel entries. Plates use a unique normalized key. Vehicle records capture make/model, class, fuel type and opening odometer. Maintenance tracks due date, status, completion date, optional cost, odometer and receipt reference. Fuel captures date, litres, odometer, cost, notes and receipt reference.
- Granted write access to owners and assigned front desk staff, and read access to assigned main office staff. Issued entry IDs to prevent duplicate inserts, serialized vehicle mutations and recorded staff attribution and status-change audit entries. Added due and overdue indicators, recorded odometer, and per-vehicle fuel totals.
- Added a responsive Fleet workspace linked from the staff portal, updated project documentation and applied migration 006 to the existing local database. Receipt uploads, electric charging logs, QR checkout, lesson assignments and WegaGPS remain pending.
- Verified lint, builds, type checks and whitespace. Tested migrations twice in disposable MySQL, and exercised vehicle creation, scheduling, marking in service, completion, fuel entry and persistence after reload in mobile Chrome. API tests verified branch and role boundaries, origin checks, duplicate plates and fuel entries, invalid odometer rejection, status transitions and totals. Restored the frontend build for the regular local API after the isolated test; app and API were reachable. No fictional vehicle or fuel records were added to the active database.

## 2026-12-01 — Staff portal visual redesign

- Prompt: Make all staff portal designs more professional and preserve the student portal design.
- Added a shared operations layout with branded desktop sidebar, mobile bottom navigation, active page indicators, role context and sign-out. Gave owner, front desk, main office and instructor distinct overview headings and existing-workflow entry points. The owner view uses real branch and staff counts and a responsive account directory.
- Updated learner registration, DMT and fleet pages with consistent branch selectors, surface and field styling, and status labels. Preserved existing role permissions and transactions, and kept student card printing free of navigation. Staff styles are scoped to the operations layout.
- Verified lint, production builds and TypeScript. Checked all four staff logins and sign-out, owner actions, registration and DMT editors, main office fleet read-only behavior, print mode and mobile fit in Chrome. The first combined browser run reported an error during the student isolation check. A dedicated rerun passed, confirming the student portal still uses its original navigation and hero. Reviewed owner, DMT and fleet screenshots. No migrations or workflow changes.

## 2026-12-03 — Pricing chart interpretation

- Prompt: Asked whether the photographed driving school price chart is understandable.
- Read the June 2026 heading, both package columns, the lesson counts per class, training and government fees, totals and listed discounts. Checked representative calculations, noted that red is the payable total and that the printed discount amounts do not always equal exactly 10% of the training fee. Identified the separate apparent hourly training rates. Interpretation only. No pricing or application changes.

## 2026-12-03 — Vehicle package pricing clarification

- Prompt: Confirm the chart pattern using the supplied vehicle types and lesson-count examples. Ignore discounts and discounted totals for now.
- Captured the supplied class mapping: A Motorcycle, B1 Threewheel, B manual car/van, B (Auto) automatic car, D Bus and CE Primemover. The selected package and per-class lesson counts determine one listed training charge and one listed government charge, including combinations. Flagged the 5-lesson manual van discrepancy: the supplied components and photographed total give LKR 15,950, while the message states LKR 15,750. No pricing or application changes.

## 2026-12-03 — Package discount rule

- Prompt: Confirmed the five-lesson manual van total is LKR 15,950. Apply discount only when a learner requests it at registration, against training charges only, using the chart's rounded discount and discounted total.
- Updated the project scope with default and discounted pricing, manual van correction and the Class A example. Specified using each package's printed amount so the discount reproduces the chart. No application or database changes.
- Verified the example arithmetic and ran a whitespace diff check. Package pricing remains an implementation task.

## 2026-12-03 — Hourly practice rates

- Prompt: Clarified that the rates below the chart apply to standalone hourly driving practice, including for people who already hold a licence and want more confidence.
- Documented Car at LKR 3,500 per hour, Bus at LKR 6,000 per hour and Primemover at LKR 12,500 per hour. Kept this service separate from registration package pricing. No application or database changes.
- Checked the amounts against the photographed chart. Hourly scheduling and billing are pending.

## 2026-12-03 — Pricing and training package implementation

- Prompt: Implement the confirmed pricing plan and training packages and save the vehicle classes.
- Added MySQL migration 007 with six vehicle classes, 36 June 2026 lesson packages and three hourly practice rates. Recorded the confirmed five-lesson manual van price and the photographed package-specific discounts. Kept hourly practice separate. New fleet vehicles use the active class catalogue.
- Added package selection to the front-desk registration form. Defaults to the standard total and applies the listed training-only discount when staff mark it requested. The server calculates the quote, checks its revision and saves the lesson counts, class labels and charges with the registration. Existing unpriced records and legacy API input remain supported.

## 2026-12-03 — Admin-only catalogue management

- Follow-up prompt: Allow future vehicle class and package changes only by the admin.
- Used the existing owner role as pricing administrator. Added catalogue management for vehicle classes, training packages and hourly rates, with audit records and inactive status. Front desk can view rates and use current packages but cannot edit the catalogue. Disabling a class makes packages containing it unavailable for new registrations. Stale quotes are rejected, and previous registration totals remain fixed.
- Applied migration 007 to the active local database and restarted the app. Hourly scheduling and payment collection remain pending.
- Verified the active database contains 6 classes, 36 packages and 3 hourly rates. Lint, builds, type checks and whitespace checks passed. The disposable MySQL integration suite verified non-owner write denial, owner price updates, class deactivation, standard and discounted totals, stale quote rejection and historical snapshot preservation. Chrome verified the owner editor, view-only catalogue, front-desk quotes and fleet class selection. Corrected an optional-class type check during implementation and narrowed the fleet select locator for the successful browser rerun. No test edits were made to the active catalogue.

## 2026-12-04 — Multilingual theory learning and practice exams

- Prompt: Review supplied DMT practice resources, create simple reading materials and at least five 40-MCQ, one-hour practice papers per Sinhala, Tamil and English medium, track reading and time, score and review answers, and gate practical booking and lifelong theory access based on the school-confirmed DMT written result.
- Reviewed the two supplied practice resources and the DMT licence process. Authored eight multilingual lessons with 48 short learning cards and a shared 48-question bank arranged as five distinct 40-question papers per medium. Added illustrations for six regulatory signs, a 60-minute mock timer, a 30/40 practice pass mark, saved answers and post-submit mistake review. Archived materials remain in staff reports after a written pass.
- Added migration 008 for lecture engagement, exam attempts and practical date requests. Registration records theory medium; earlier registrations use English. Estimated active reading comes from recent foreground heartbeats and explicit read confirmation. Added staff attendance-independent reading and exam reports, plus a view of preferred lesson dates.
- Enforced server-side exam ownership, expiry and write serialization with DMT revisions. Initial theory opens after sign-in. Failure or absence requires a later scheduled written attempt for renewed access. A confirmed pass in history permanently closes lectures, exams and answer review, and unlocks practical lesson requests. Availability checks, instructor assignment and confirmed bookings remain pending.
- Applied migration 008 locally. Workspace lint, builds and type checks passed after correcting initial lint and import errors. The content test and disposable MySQL integration passed for all three media, active reading, one open attempt, time expiry, correct answer reveal, privacy, failure/resit reopening, permanent pass gating and staff reporting. No production deployment.
- Verified the mobile student portal in Chrome. The test account entered Theory from shared sign-in, marked a lesson read, submitted a timed mock and saw the score and answer review. Main office could see that lecture and attempt in the branch report. Retained these entries in the fictional test account for inspection.

## 2026-12-04 — Driving instructions and sourced sign images

- Prompt: Add driving instructions based on Perera Driving School’s English tutorials and use road sign images from Wikipedia’s Road signs in Sri Lanka article.
- Reviewed the tutorial index and selected individual topics. Wrote four new instruction modules (12 cards) in English, Sinhala and Tamil covering preparation, manoeuvres, following distance, difficult conditions and emergencies. Included them in the existing reading and engagement workflow. Staff progress now derives its lesson list from the catalogue and includes all 12 modules.
- Bundled 15 PNG thumbnails from the Wikipedia article (six regulatory signs, six warnings and three traffic lights). Replaced approximations in lessons and included the images with matching mock exam questions. Verified the Wikimedia file license records and added a linked credits page with authors and licenses.
- Kept existing mock question selectors, reported scores, DMT access rules and reading records. Updated usage and scope documentation. No new database migration.
- Verification passed: lint, builds, type checks, whitespace, learning content and PNG/credits tests, and disposable MySQL integration including read tracking for the newest instructional lesson. In mobile Chrome, verified all four instructional modules were listed, opened a reversing lesson, loaded all 15 sign images and opened the credits page.

## 2026-12-04 — Use the supplied road-sign library

- Prompt: Use all images in the root road-signs folder in the learning materials.
- Identified 133 WebP files, including one byte-identical duplicate, and one PDF. Matched the 132 distinct images against the reference article and added six searchable groups with Sinhala, English and Tamil captions. Updated existing lesson and mock images to use the supplied files. Used the supplied 50 km/h sign and adjusted the example wording to match it. Kept the exam structure and answer positions.
- Updated image attribution and the learning content test for all 132 distinct assets and the mock illustrations. No database migration.

## 2026-12-04 — Move images into the application

- Follow-up prompt: Move the supplied files into the application from the project root.
- Moved all 133 WebP files into the application's public road-sign library, including the duplicate source file. Show each distinct sign once in the gallery. Kept the PDF at the root and removed the earlier app-generated replacements after switching their references. Updated README and scope documentation.
- Verification passed: workspace lint, builds and TypeScript, asset and mock-reference tests, and mobile Chrome checks of all six groups, 49 warning cards, search filtering, displayed WebP images and credits. Initial browser assertions used the old group order and an ambiguous warning-sign label. Scoped the selectors to the relevant section and reran successfully.

## 2026-12-04 — Student theory and learning redesign

- Prompt: Make the theory and learning page more visually inviting and interesting for students.
- Redesigned the signed-in Theory experience in `apps/web/features/student/learning/learning-ui.tsx` and `learning.css`. Added a welcome panel illustrated with bundled signs, topics-read progress and a shortcut to the next unread topic. Grouped Lessons, Driving tips, Road signs and Mock exams into four responsive views with localized labels.
- Updated the lesson reader and searchable road-sign cards. Refreshed mock paper cards, the live timer, answer states, question navigation and score review. Selecting another question scrolls back to its prompt. Existing curriculum, progress records, exam rules and DMT access logic are reused. This change requires no migration.
- Verification passed: workspace lint, builds, type checks, learning content and bundled image tests, and whitespace checks. Signed-in Chrome verified the overview, lesson shortcut, driving tips, sign search and mock-paper list at 320, 390 and 1440 pixels. At 390 pixels, verified the live timer, saved answer and 40-question navigation using the local test student. Inspected phone and desktop overview screenshots and the phone exam screenshot. Browser checks used the English test student. No deployment required for local review.

## 2026-12-04 — Practical training, booking and attendance

- Prompt: Assign an instructor and vehicle from the learner’s branch. Use the purchased registration package to cap booking per class. Require office payment for extras. Unlock booking only after the school records the official DMT written pass, permanently closing student theory. Let learners book their assigned instructor’s availability, show a digital ID at the branch and have the instructor scan twice to start and complete a lesson. At completion, save practised topics, an overall score and optional comments.
- Added migration 009, the NestJS training module and role-specific portal screens. The student opens My lessons. Staff open Training from the staff workspace or the branch registration. Continued to use the original registration package snapshot and DMT revision history. Preserved historical date-request records. A registration without a purchased package snapshot has no bookable allowance.
- Office staff assign per purchased class and log paid extras against a receipt and amount. The instructor or office publishes fixed one-hour Sri Lanka time slots, up to 90 days ahead, and can withdraw unbooked slots. One booking reserves one credit. Branch and registration locking enforce slot, vehicle and learner exclusivity and allowance on concurrent submissions. Repeated requests for the same booking and matching receipt are idempotent.
- Generated short-lived digital attendance codes with a hash stored in MySQL. Only the booked instructor or owner may use the two scans to transition the session. Both transitions write an audit entry. Saved the skills, score from 0 to 100 and optional comments with completion. Student and staff schedules refresh while visible. Added local QR display and camera decoding dependencies and updated README, architecture, scope and security guidance.
- Applied migration 009 to the local MySQL database. Fixed an initial database collation mismatch on package class comparisons. Passed lint, builds, type checks, learning content tests, whitespace and disposable MySQL tests covering DMT gate, branch and role denials, concurrent allowance, shared vehicle collision, receipt retries, withdrawal refusal for a booked slot, QR time and ownership checks, replay rejection and recorded feedback.
- Verified mobile Chrome sign-in, theory lockout, booking, allowance decrement, both QR camera decodes with simulated video and saved feedback. Used a test-only clock adjustment to bring a fictional booking into the attendance window. The completion decode was verified in a fresh camera session after a timeout in the first simulated stream. A physical phone camera and production deployment were outside local verification. Booking cancellation and no-show policy are not implemented.

## 2026-12-04 — Separate practical test student

- Follow-up prompt: Create another student profile that has passed the DMT exam to test practical training.
- Created fictional registration RS-000002 in the local Test Branch with a purchased 15-lesson Class A package, office-confirmed written pass, branch instructor, fictional training vehicle and published hours. Kept test sign-in details in the private local application-support folder. The original theory test account stays available.
- Verified sign-in, direct theory access rejection and practical portal access. Retained a completed example with a score and instructor comments to demonstrate feedback. The booking used one lesson and the account has fourteen lessons remaining, with future slots available for further testing.
- The front-desk browser check also passed for registration lookup, assignment save and viewing the completed session score in the staff workspace.

## 2026-12-04 — Practical lessons visual refresh

- Prompt: Improve the student portal’s practical lessons page with a more engaging, interactive visual presentation.
- Updated the practical student view and its scoped stylesheet. Added a branch header and lesson balance, class progress and assignment cards, selectable Sri Lanka dates and times, and a booking summary. Added Booked and Completed views, expandable instructor feedback and a styled digital ID. Kept the existing booking, DMT and attendance APIs.
- Workspace lint, builds and types passed. Signed-in Chrome checks at 320, 390 and 1440 pixels verified date and time selection, booking-button state, completed session feedback and no horizontal overflow. Reviewed mobile and desktop screenshots. The visual check selected times without submitting a new booking or scanning a QR code.

## Practical training lesson checklist

- Prompt: Use the seven supplied topics for practical training, from Dashboard through Road signals.
- Replaced the instructor completion checklist in the training API, which supplies and validates the portal options. Standardized “break” to “brake” and lightly edited the labels for readability. Existing completed-session records retain their saved topic labels. No migration was required.
- API build, completion validation, disposable MySQL training integration and whitespace checks passed. The browser was outside this verification.

## Dashboard-light guide for practical training

- Prompt: Turn the supplied Dashboard-Lights-1.pdf into learning material available on the practical side of the student portal.
- Reviewed the symbol pages and embedded image positions. Added 99 distinct embedded illustrations, including alternate symbols, with original short English explanations and six categories. Skipped the repeated image placement and the final article page. Cross-checked critical warning guidance against a manufacturer handbook.
- Added a collapsible, searchable guide to My Lessons. A separate authenticated training endpoint requires a confirmed DMT written pass. Illustrations are bundled static assets. The supplied PDF and temporary extraction scripts remain outside the repository. Updated README, architecture and scope. No migration was required.
- Workspace lint, builds, TypeScript and whitespace checks passed. Signed-in mobile Chrome verified that the theory student could not access the guide and the practical student could open it, switch categories, find a warning and load its image. Verified matching files for all 99 entries and checked the unauthenticated response.

## Illustrated practical lesson selection

- Prompt: Use small cards inspired by the supplied date-picker screenshot for the instructor's lesson completion form. Each card should show the topic illustration above its name and support selecting several topics for one session.
- Updated the staff completion form and training stylesheet. Matched the rounded cards and purple selection state, added seven distinct illustrations and visible checkmarks, and kept native checkboxes for keyboard and screen-reader access. The existing completion form sends every selected topic in one submission.
- Workspace lint, build, type checks and whitespace passed. Signed-in Chrome at 320 and 1440 pixels verified all seven cards, independent click and keyboard selection, and multiple form values. The browser used a simulated in-progress session and did not submit a completion.

## Vehicle handover and digital employee ID

- Prompt: Locate and implement the instructor vehicle workflow so office or front desk staff scan the instructor’s digital employee ID from their portal before vehicle handover.
- Added migration 010, branch-scoped vehicle handover endpoints and a staff Vehicle handover page. Office staff can download vehicle QR labels. Instructors scan the label to request a vehicle, linking an eligible learner booking for teaching or adding notes for other purposes. The vehicle lock prevents multiple active handovers. Pending requests are valid for one hour.
- Added request-specific employee ID codes valid for two minutes. Front desk, main office and owner can scan and confirm releases for their allowed branches. A separate actor is required to confirm release, and the employee code is cleared when used. Release and return timestamp and actor are recorded. Non-teaching returns require a receipt reference. Private file attachments remain pending.
- Applied migration 010 locally. Verified an instructor-to-front-desk refuelling handover in Chrome with simulated cameras for both scans. Verified missing vehicle QR rejection, invalid employee ID rejection, instructor release denial, required receipt reference and successful return. The first browser run had an ambiguous vehicle selector. Scoped it to the label generator and reran successfully. The checks used fictional vehicle records and retained the completed handovers. Updated README, architecture, scope and security docs.

## Instructor workspace visual and interaction refresh

- Follow-up prompt: Make the instructor’s Training and other portal screens interactive and visually professional.
- Refreshed the instructor overview, Training and Vehicle handover. Added direct task cards, visible session counts, Schedule and Availability views, Active and Completed filters, a separate office Assignments view, and a mobile handover view that opens after submitting a vehicle request. Shared the staff visual styles and kept role-specific navigation.
- Workspace lint, builds, type checks and whitespace passed. Verified responsive signed-in instructor navigation at 320, 390 and 1440 pixels. Inspected mobile Training and Vehicle handover screenshots. Verified switching Schedule and Availability, completed lesson feedback, and the handover interactions. A physical camera and production deployment were outside verification.

## Reusable student and employee digital IDs

- Prompt: Give student, instructor and staff accounts a reusable digital ID for scanning and attendance without generating a new QR each time.
- Added migration 011 and self-only student and staff ID endpoints. MySQL assigns one random identifier per account on first access. Added a shared ID dialog in the staff header, student Profile and My Lessons, and retained the shortcut from pending handovers. Removed per-session and per-handover QR generation endpoints. Historical checkout and attendance records were preserved.
- Lesson start and completion now compare the reusable student ID with the booked registration and retain the instructor, branch, timing and state checks. Vehicle release compares the reusable employee ID with the driver and retains branch and actor checks. Updated README, architecture, scope and security docs.
- Applied migration 011 locally. Workspace lint, builds, types and whitespace checks passed. Chrome verified the same QR after reload for both test students and all four staff roles, correct account separation, and 320-pixel layout. Disposable MySQL verified concurrent provisioning, wrong-ID and state rejection, the same student QR at start and completion, and the same employee QR on multiple vehicle requests. Fixed a test assertion to handle the synchronous wrong-branch denial and reran. A live local vehicle handover passed with simulated camera feeds.

## Digital ID card design

- Prompt: Style the digital ID like the supplied mobile employee card reference.
- Restyled the shared student and employee ID dialog as a portrait Ruwansiri card with a dark branded header, the cardholder name, initials, a role or branch, and a high-contrast QR panel. Student cards show the existing registration reference. Used initials because the application has no account portrait on this card. Added the role and branch to the appropriate self-only API responses.
- Workspace lint, builds, TypeScript and whitespace checks passed. Signed-in Chrome at 320 pixels verified card details and stable QR rendering after reload for all four staff roles and both test students. No schema migration was required.

## First-sign-in camera portrait and digital ID redesign

- Prompt: Require all students and staff to capture their profile image with the front camera at first login, with no file upload option, and improve the ID design.
- Added a shared portrait setup screen before the signed-in student and staff workspaces. It requests the front camera, provides a live preview and supports capture, retake and confirmation. Stops camera tracks after capture or on navigation. Existing accounts without photos see setup on their next visit.
- Added migration 012, self-only photo status and capture endpoints, and bounded JPEG validation and re-encoding with Sharp. Saves one private portrait per account, without metadata, and serves it with the account holder's no-store ID response. Redesigned the ID with a larger portrait, clearer name and role/branch details, and a separate high-contrast QR area. QR identity and the scan workflow stay the same.
- Applied migration 012 locally. Workspace lint, build and type checks passed. Signed-in Chrome tests used a simulated camera for the local instructor and practical student at 320 pixels. Verified the setup gate, lack of a file picker, rejection of malformed input, live capture, retake, persistence, repeat access and the portrait on the ID. Removed only the simulated portraits from the fictional accounts after verification. Physical front cameras and browser-level camera provenance were outside verification. Updated the README, architecture, scope and security documents.

## Landscape e-ID design

- Prompt: Use the supplied institutional e-ID image as the visual reference for all users.
- Redesigned the shared student and employee ID as a landscape Ruwansiri card with a framed portrait, formal header, registration or role details, and gold footer. Placed the scannable QR in a separate panel below the card. Kept the existing account QR and camera portrait behavior.
- Passed workspace lint, builds, type checks and whitespace checks. Verified the landscape card, portrait and QR panel in signed-in Chrome at 320 pixels for an instructor and a student. Used an existing portrait where present and a simulated capture otherwise. Removed only the temporary simulated portrait after testing.

## QR on the digital ID card

- Prompt: Include the QR directly on the ID for all users.
- Moved the shared student and employee QR into the card body above the gold footer. It sits beside the identity details on wide screens and beneath them on phones, with a white quiet zone and the existing QR value.
- Signed-in Chrome verified the embedded QR and minimum display size at 320 pixels for staff and student cards. Workspace lint, builds, type checks and whitespace checks passed. Physical scanning was outside this visual verification.

## Vehicle categories on digital IDs

- Prompt: Show vehicle categories on the front of the instructor and student IDs.
- Added a vehicle category field to the front of both cards. Student categories come from the registration, including purchased package classes. Instructor categories are the distinct classes on their training assignments in branches they can access. Other staff cards retain their existing fields. IDs reload details each time they are opened so later assignments show up. No migration was required.
- Signed-in Chrome verified Class A on both card types at 320 pixels using the local instructor and practical student. Workspace lint, builds, type checks and whitespace checks passed.

## Vehicle checkout selection, return scans and expense receipts

- Prompt: Let instructors choose an eligible vehicle, show their employee ID inside the checkout process, have an authorized officer scan and approve release, rescan at return, and record vehicle expenses with a photographed or selected receipt image.
- Changed Vehicle Handover to select from branch vehicles eligible through instructor training assignments or upcoming bookings. Teaching requires a matching learner booking. Other purposes require notes. Checkout opens the driver's existing ID automatically. Authorized staff must scan it separately for release and return. The old non-teaching receipt-reference requirement is replaced by the expense attachment workflow, while historical references remain visible.
- Added migration 013 and private expense records with LKR amount, type, description, author and a required receipt. The client supports a phone camera or an image picker. The server normalizes the image and protects reads and writes by branch, role and handover ownership. Entries are tied to the handover and do not post fuel volume or accounting transactions.
- Applied migration 013 locally. Disposable MySQL verified eligibility, correct and incorrect ID transitions, repeated transition rejection, receipt validation, duplicate-expense protection and receipt privacy. Chrome verified eligible selection, automatic ID display, simulated release and return scans, attaching an uploaded image, saving an expense and office receipt access. Used the fictional vehicle account and retained the completed test handover. Physical phone camera capture for receipts was outside local verification. Updated README, architecture, scope and security guidance.

## Vehicle checkout interface refresh

- Prompt: Make the vehicle handover checkout more visually engaging and easier to use on a phone.
- Replaced the checkout dropdowns with illustrated trip-purpose buttons, vehicle cards with availability and selection states, and learner booking cards. Shows trip details after vehicle selection and a checkout summary before the ID opens. Keeps required notes for non-teaching trips and puts optional notes behind an expandable control. Reused the existing checkout, return and expense endpoints.
- Workspace lint, builds, type checks and whitespace checks passed. Reviewed the 390-pixel checkout screenshot and verified selection, disabled confirmation until details are entered, automatic ID display, simulated release and return scans and expense receipt attachment through the normal local workflow.

## Distinct student digital ID

- Prompt: Create a completely different design for student IDs.
- Added a student-specific forest-green portrait card with a mint school mark, separate branch and class panels, and an integrated white QR area for lesson attendance. Kept the shared dialog behavior and existing ID data. The employee card uses its existing layout.
- Workspace lint, builds, type checks and whitespace checks passed. Verified the student portrait, Class A, embedded QR and 320-pixel layout in signed-in Chrome. Reviewed the student screenshot with the QR masked and verified the existing instructor card through its normal entry point.

## Instructor titles and digital ID palettes

- Prompt: Support Assistant Instructor, Instructor and Senior Instructor as job titles with the same instructor access. Give their IDs different colours with a premium finish for seniority.
- Added migration 014 for an instructor-only title field. Existing instructor accounts default to Instructor. Owners can choose a title at account creation and update it from the staff directory. Updates are audited. The API authorization role stays instructor for all titles.
- Added the title to instructor portal identity and digital ID. Assistant Instructor uses slate blue and silver, Instructor uses plum and gold, and Senior Instructor uses charcoal and brighter gold. Updated the README, scope and architecture.
- Applied the migration locally. Workspace checks and whitespace checks passed. Verified title validation, owner editing, instructor self-edit rejection, three distinct ID palettes and the same Training access for each title in Chrome at 320 pixels. Restored the test instructor’s original title afterward.

## Owner user management

- Prompt: Give owners a user-management area where they can edit existing users.
- Added **Staff → Users** and an owner overview shortcut. The directory provides staff search and a paginated student account search by name, mobile, reference or branch. Owners can edit staff names, sign-in emails, roles, instructor titles and branches. Student editors cover full name, name with initials, email and sign-in mobile. This applies to registrations with an existing sign-in account.
- Added owner-only, validated and audited update endpoints. Changes preserve account and registration IDs. Staff changes update role and branch membership atomically and prevent self-demotion or removal of access required by current work. Changes to staff access or sign-in email and changes to student sign-in mobile revoke existing sessions. Added a shared lock to instructor assignment validation to coordinate with concurrent staff-access edits. No migration required.
- Fixed a type issue in the paginated student result, then verified staff and student edits in signed-in Chrome at 320 pixels. Confirmed duplicate email rejection, non-owner denials and self-demotion protection. Separate local API checks confirmed staff role change, sign-in email/mobile updates, revoked sessions and successful new sign-ins. Restored the fictional account values afterward. Updated README, scope, architecture and security guidance.
- Final workspace lint, builds, type checks, whitespace and disposable MySQL training integration passed.

## Silver, Gold and Diamond instructor IDs

- Prompt: Give Assistant Instructors a Silver ID and badge, Instructors a Gold ID and badge, and Senior Instructors a premium Diamond ID and badge.
- Updated only instructor ID styling and badge display. Silver and Gold use medal icons and metallic finishes. Diamond uses a gemstone icon, faceted blue accents and a brighter footer. The existing title, vehicle categories and usable QR remain on the card.
- Workspace lint, builds, type checks and whitespace checks passed. Chrome verified the badge labels, icons, distinct palettes and mobile fit at 320 pixels. The first browser assertion compared the rendered uppercase text case-sensitively. It passed after checking the underlying badge text. Inspected the Diamond card screenshot with private fields masked and restored the test account's original title.

## Interactive role dashboards

- Prompt: Improve the app’s visual presentation and interactions for each role. Put useful statistics and charts first in the owner portal.
- Added a branch-scoped staff overview API with live counts for enrolment, practical lessons, fleet handovers and upcoming DMT exams. The instructor view is scoped to the instructor’s own work. Exam aggregates are exposed to the owner and main office. Charts group records by Sri Lanka date.
- Reworked the staff home page with role-specific metrics, linked cards, branch selection, 7/30/90-day periods, trend bars, selectable data points and branch comparison. Front desk sees the card and key queues, main office sees upcoming exams, and instructors see their training schedule measures. The student home now shows the next booked lesson and practical lesson balance where applicable. No migration was needed.
- Workspace lint, builds, TypeScript and whitespace checks passed. Signed-in Chrome at 390 pixels verified all five dashboards, chart selection and branch filtering, and instructor denial for an out-of-scope branch. Reviewed the owner’s mobile screenshot. Resolved an ambiguous front-desk heading during browser testing. Restarted the local development services for verification.

## Preserve owner operations

- Follow-up prompt: Keep administrative operations available to the owner and make them secondary to oversight.
- Kept the owner’s operational permissions and existing workspace links. Placed those links below the reports and kept branch and staff administration in an expandable section. Verified in Chrome that it starts collapsed and opens to the existing forms.
- The desktop owner check also passed at 1440 pixels, including the 90-day chart, branch filtering and opening the administration section.

## 2026-12-05 — Remaining portal work review

- Prompt: List what remains in each portal.
- Compared the current routes and feature code against the project scope and implementation history. Identified outstanding student account lifecycle, document handling, booking exceptions, DMT follow-up, finance, instructor payroll, reporting, notifications and WegaGPS work. Distinguished existing receipt capture and provider placeholders from full integration.
- Corrected stale README and scope wording about confirmed practical booking and the superseded vehicle-label scan flow. Whitespace check passed. This was a code and documentation review. Live integrations and workflow tests were outside this review.

## 2026-12-05 — Group lesson slots and rescheduling

- Prompt: Allow several students in the same instructor slot, let the instructor choose its booking capacity, let students reschedule their own bookings, and let instructors reschedule or cancel an entire slot.
- Added migration 015 for slot capacity, soft cancellation and recorded schedule changes. Existing slots remain one-place slots. Instructors and authorized office staff can publish up to 30 places, move an upcoming slot with all its bookings or cancel it and release every reserved lesson credit. Students can move an upcoming unstarted booking to another eligible slot without using a separate credit. Shared vehicles are permitted inside the same group slot. Conflicts across different slots, started bookings and outstanding vehicle handovers are checked.
- Updated student lesson cards, the availability picker and staff Training. Students see places available and cancelled or rescheduled bookings. Staff see occupancy and controls for each future slot. Updated fleet eligibility, owner metrics and staff access changes to disregard cancelled slots. Updated README, architecture and scope.
- Applied migration locally. Workspace and whitespace checks passed. Disposable MySQL verified concurrent capacity claims, student ownership, lesson credit preservation, whole-slot move/cancellation, cross-instructor denial and reopening a cancelled time. Signed-in mobile Chrome verified publishing, student rescheduling, instructor move and cancellation and visible returned credit. Corrected browser selectors during testing and cancelled the temporary test slots after validation. No automatic notifications were added.

## 2026-12-05 — Front-desk workflow

- Prompt: Track enquiries through registration, file signed applications and track documents, collect deposits and instalments with receipts and balances, and link eligible handover expenses to fleet or finance.
- Added migration 016, branch-scoped front-desk endpoints and registration workspace panels. An enquiry prefills a registration and is linked atomically when the registration is saved. Signed applications accept photographed or uploaded page images and are re-encoded into private storage. The payment ledger records collected cash, card and transfer payments against the saved package total, produces stable printable receipts, and prevents overpayment and duplicate submissions.
- Front desk and owners can link an eligible handover expense to an existing same-vehicle, same-amount fuel or completed maintenance or repair entry. Linking avoids duplicate expense posting. Finance journal posting and online checkout remain pending. Main office has read access to the branch learner records. Updated README, architecture, scope and security.
- Applied migration 016 locally. The mobile browser test verified the enquiry conversion entry point, conditional checklist, attachment viewing, deposit and instalment recording, receipt issue and balance. The API portion verified registration and payment retries, balance limits, and branch and role isolation. Corrected test navigation and checkbox timing before rerunning successfully. Used fictional local records and retained them for inspection.

## 2026-12-05 — Required registration documents

- Follow-up prompt: Require five black-and-white passport-size photos, the original birth certificate, NIC copy, driving licence copy only if the learner holds a licence, and the medical certificate.
- Added the exact receipt checklist under Documents & payments, based on the recorded existing-licence field. Signed application images are filed separately. Verified a five-item checklist for an existing licence holder and server rejection of a licence copy check when it does not apply.

## 2026-12-05 — Local demo usernames and passwords

- Follow-up prompt: Make the local demo sign-ins use short role usernames and the same supplied demo password.
- Added opt-in loopback-only aliases for the six known fictional accounts and configured them in the private local environments. Updated their hashes and private fixture notes and revoked old demo sessions. The feature defaults to disabled and rejects production or non-loopback configuration. Verified sign-in for all six aliases, including the front-desk username from the shared login page. Credentials are omitted from repository history.
- Final workspace lint, builds, type and whitespace checks passed. Disposable MySQL confirmed that parallel payments cannot overpay, receipt retries preserve the receipt number, an inapplicable licence item is rejected, and matching fleet links are authorized and idempotent.

## 2026-12-05 | Main office DMT paperwork, licence tracking and reminders

- Prompt: let main office users manage DMT paperwork and document follow-up, track learners through licence issuance, and automate exam and retest reminders. Reuse exam dates and results already recorded in the app.
- Added migration 017 and a branch-authorised DMT case service and controller actions. Main office staff and owners can see missing registration documents and signed-application status, record paperwork status and follow-up dates and notes, and record a confirmed licence number and issue date. A licence save requires accepted paperwork and a recorded practical pass. Changes share the exam record’s registration lock, reject stale case revisions and record the staff actor in the audit log.
- Added branch queue filters and case summaries to the registration workspace, plus the paperwork, document and reminder panels. Reused the existing official exam editor and front-desk document detail. Updated the migration instructions, scope, architecture, security and example API environment.
- Added an opt-in reminder worker to the existing Text.lk integration. The chosen window begins at 09:00 Sri Lanka time on the calendar day before the saved exam or retest. The worker reads current official revisions, groups an overlapping exam and retest under the retest notice, and shares the existing unique dispatch record with manual sends. No real SMS was sent. Provider acceptance and uncertain outcomes remain visible in the case. An uncertain send is held for provider review and blocks automatic retries.
- Verified migration 017 against local MySQL 8.0, lint/build/type checks, and the SMS adapter tests. Local API checks with fictional data covered role and branch isolation, queue filters, stale edits, rejected premature issuance and saved licence issuance. Verified the case and document views in Chrome at 390 px. Exercised the reminder worker on local MySQL with a mocked gateway, including superseded/cancelled dates, same-day exam/retest overlap and concurrent workers. Replaced a query that failed against local MySQL with JSON object matching and reran the worker check successfully.
- Remaining dependency: enable the automatic reminder setting with approved Text.lk credentials and verify live delivery when authorised. Staff continue to submit paperwork and correspond with DMT directly.

## 2026-12-05 | Registration package picker and fixed front-desk branch

- Prompt: replace the oversized training-package dropdown in the registration screenshot with a more polished, approachable experience. Front-desk officers should open their assigned branch automatically and see only its data.
- Replaced the dropdown in the trainee application with a responsive, searchable card picker. Cards show vehicle classes, lessons per class and the standard total. Staff can browse single-vehicle packages and bundles, then review the selected package and existing charge and discount breakdown. The form still sends the selected package ID and revision and an explicit discount request for server-side validation. The picker supports keyboard selection, Escape and focus restoration.
- Replaced branch selectors with a read-only branch label on the front-desk overview, registrations, training, vehicle handover and fleet pages. The overview uses branch-scoped API data and presents its activity chart at full width. The training workspace ignores branch URL overrides for front desk. Owner and other staff branch selection continues through the shared workspace controls.
- Updated staff-account create and edit forms to present a single branch choice for front desk. The API now requires exactly one branch when creating or editing a front-desk account and blocks staff access if a legacy front-desk account has zero or multiple branches. An owner can correct the assignment. A local read-only check found no such accounts. Updated README, architecture, scope and security documentation.
- Verified with `npm run check` and `git diff --check`. Chrome at 1440, 390 and 320 px covered package search, no results, bundle selection by keyboard, focus return, discount totals and branch display. Verified that an owner still sees a branch selector, an intercepted registration submission includes the package ID, revision and discount flag, unassigned branch reads return 403, and invalid front-desk branch assignments return 400. No migration or deployment was needed.

## 2026-12-05 | Owner-only vehicle registration

- Prompt: only admin or owner can register new vehicles. Front-desk officers must be unable to register them.
- Added an owner role check to the fleet registration endpoint and restricted the Register vehicle action to owners in the fleet workspace. Admin sign-in uses the existing owner role. Front-desk maintenance and fuel access stays branch-scoped.
- Updated the fleet integration suite to check front-desk and main-office denial, owner registration and duplicate plate handling, and front-desk maintenance and fuel operations. Updated README, scope and security documentation.
- Verified lint, build, type checks, the local fleet integration suite with fictional data, and the visibility of the registration action in Chrome using owner, front-desk and main-office accounts. No migration or deployment was needed.

## 2026-12-05 | Front-desk payment desk

- Prompt: give front-desk officers a polished POS-style workflow to charge students, backed by real operations.
- Added the Payments workspace and staff navigation and overview links. Front desk automatically opens its assigned branch and owners can choose a branch. Cashiers can search all branch registrations by name or registration number, see package and outstanding amounts, and open a student for checkout.
- Replaced the payment form with a shared checkout in the desk and learner record. It supports deposits and instalments, quick amounts and full balance, cash tender and change, card-terminal and bank-transfer references, and printable receipt history. An uncertain response retains the same payment details and request ID while checkout stays open. Receipt history is available if an operator leaves the checkout.
- Added a branch-authorised cashier search and nullable cash tender in migration 018. Reused the existing transactional ledger, balance check, unique receipt and request keys, and cashier audit. Cash change is computed from tender and payment in minor units. Existing receipts retain compatibility. Updated the README and owning scope, security and architecture docs.
- Applied migration 018 locally. Lint, build, type checks and whitespace checks passed. Chrome at 390 px verified navigation, lookup, checkout, change, print visibility and reopening receipts. Local API/MySQL checks verified cash, card and transfer recording, under-tender and missing-reference rejection, branch and role permissions, one receipt after a committed response was deliberately dropped and retried, and concurrent attempts to settle a balance. Removed fictional QA registrations and payments after verification.
- Card and bank transfers are confirmed through the terminal or bank before recording them. Gateway settlement remains pending provider configuration.

## 2026-12-05 | Professional payment receipt

- Prompt: redesign the payment receipt so it looks more polished and professional.
- Replaced the inline receipt with a shared branded document for new and reopened receipts in both the payment desk and learner record. The preview gives the amount and receipt number priority, groups the learner and transaction details, and includes cash tender and change when recorded. Reused payment and receipt formatting across the preview and history.
- Added a dedicated print surface that uses the same receipt details and excludes payment controls, history, and workspace navigation. It uses outlined sections for readability without background printing. The redesign uses the existing receipt records and requires no migration.
- Verified lint, build, type checks, and the local MySQL checkout workflow. Checked previews at 390 px and 1440 px. Generated A4 and 80 mm browser print PDFs, confirmed each contained a single receipt on one page, and inspected the narrow print rendering. Removed the fictional QA payments and learner after verification. Physical printer output was not tested.

## 2026-12-05 | Custom instalments and split checkout

- Prompt: improve the POS with custom instalments, split payments and related cashier features.
- Added an instalment schedule editor for up to twelve dated amounts against the remaining package balance. The POS shows paid, upcoming, due-today and overdue instalments and can prefill the next unpaid amount. Revised plans preserve prior versions. Payments are allocated to the earliest unpaid due amount.
- Added mixed cash, card and transfer checkout with a live allocated total and cash change. Migration 019 adds the tender breakdown to the existing ledger and stores revisioned instalment plans. A split checkout commits as one ledger entry with one numbered receipt and audit event. The receipt shows the tender breakdown. Existing single-tender receipts remain readable.
- Verified migration 019, lint, build and type checks. Exercised plan totals, stale revisions, role permissions, retries, duplicate tender rejection and concurrent overpayment protection against local MySQL. Verified a cashier can create a schedule at 320 px and collect mixed cash and card against the next instalment. Cleaned up fictional fixtures. Card and transfer authorisation remains with the external terminal or bank.

## 2026-12-05 | Four-button mobile navigation

- Prompt: keep three important destinations and a More button on the mobile bottom bar. Put other pages in More and keep the selected page visible in the bottom bar.
- Added a shared mobile bar and More dialog with role-specific pinned pages. Selecting an overflow page promotes it to the third primary slot and moves the displaced destination into More. The sheet closes on selection, Escape, backdrop click or the close button. Desktop sidebars retain their normal destinations.
- Verified the active page and displaced page behaviour on 320 px and confirmed that the desktop sidebar returns at desktop widths.

## 2026-12-05 | Apply mobile navigation to all roles

- Follow-up prompt: use the same mobile menu pattern for every role.
- Applied the shared bar to owner, front desk, main office, instructor, and the student portal. Student destinations still follow the current theory or practical access stage. The instructor has three workspace destinations, so More contains digital ID and sign-out actions.
- Browser checks covered all staff roles and student theory and practical accounts. Confirmed four bottom buttons, active-page promotion where overflow pages exist, and no horizontal page overflow at 320 px. Did not deploy.

## 2026-12-05 | Account settings, mobile text and contact approvals

- Prompt: make mobile text smaller by default and let all users adjust it in a separate settings page. Support display name, password changes and other preferences. Require verification and admin approval for replacement email or phone, preserve prior values privately for admins, and ask for confirmation when reusing a previous contact.
- Added Settings to staff and student navigation. Device default uses a 15 px root at the standard browser font size on mobile. Added persisted compact, standard and large text presets and reduced motion. Student display name is separate from the registered name on official student IDs. A signed-in password change requires the current password, follows the existing minimum length, stores only an Argon2id hash and revokes sessions.
- Added migration 020 for preferences, staff mobile and a private contact history/review queue. Owners verify control of the proposed email or number outside the app and attest to that verification before approving. Pending or rejected requests leave the current contact active. Approval updates the contact and linked identifier in one transaction and revokes sessions for changes to sign-in contacts. Direct owner contact edits also preserve prior values. Self-service responses include only current contacts and request status, with a confirmation prompt when the submitted value was previously used.
- Verified against local MySQL and Chrome at 320 px. Covered owner-only history, pending and rejected requests, approval, confirmation of a prior email, password validation and session revocation, student mobile synchronization, digital ID registered-name preservation, and text-size persistence after reload. Fixed the MySQL review join and added an explicit student Settings route after local testing. Removed fictional QA accounts. Updated README, architecture, scope and security docs. No automated OTP provider or deployment was added.

## 2026-12-05 | Fixed-size printable identity cards

- Prompt: keep employee and student IDs the same width and height across screen sizes, use standard identity card dimensions, follow the supplied landscape design and let users print their own cards.
- Consolidated the student and employee renderers into one fixed ID-1 card at 85.60 × 53.98 mm. Kept the branded header, portrait, student or employee details, vehicle categories where applicable, stable QR and instructor rank badges. The preview scrolls on narrow screens. The print surface isolates the card and uses the same dimensions. Updated README, architecture and print usage notes.
- Verified employee and student card sizing in Chromium at 1100, 390 and 320 px, PDF isolation and nominal print dimensions. Decoded QR symbols from 300 DPI PDF renders. Physical printer output remains untested. No migration or deployment was required.

## 2026-12-05 | Owner printing for staff and student IDs

- Follow-up prompt: let the admin print anyone’s ID.
- Added Print ID actions to both User Management lists and an owner-only, no-store API. Owner requests reuse the personal credential builders and write an access audit event without storing QR values or portraits in the event. Updated security documentation.
- Verified the admin directory can open staff and student cards, both owner responses match the respective personal credentials, non-owner requests are rejected, unknown accounts return 404, and the owner’s student PDF contains a scannable QR. Lint, build, type checks and whitespace checks passed.

## 2026-12-06 | Admin bulk identity printing

- Prompt: let admins print student and employee IDs in batches, choose how many fit on each sheet and resize the cards while preserving their proportions.
- Added persistent selection across the staff and student directory tabs, a loaded-results shortcut and an A4 sheet setup with portrait or landscape, width, proportional height, cards per sheet, copies per person and a first-sheet preview. The default is ID-1 size and automatic capacity. The browser splits the selected copies into separate sheets and prints only those cards.
- Added one owner-only batch credential lookup with origin validation, duplicate checks, no-store responses and an access audit entry per selected account. Reused the existing QR and card renderer. The chosen limits are 50 people and 100 printed cards per job.
- Verified the mixed staff/student workflow at 390 px, denied non-owner and duplicate requests, and checked individual QR parity. Generated a two-page landscape PDF with three custom-width cards per sheet and a two-page portrait PDF at standard size with one per sheet. Measured both rendered sizes and decoded all six QR codes from the custom batch. Physical printer output was not tested. Updated README, architecture and security docs. No migration or deployment was needed.

## 2026-12-07 | Text.lk Sender ID authorization letter

- Prompt: create a Text.lk request letter in the voice of Ruwansiri Driving School, using the supplied WhatsApp image as a reference for a separate letter.
- Created an editable Word letter outside the repository. Proposed Ruwansiri as the Sender ID and explained its relationship to the school name. Used transactional exam and retest reminders as the purpose and included an illustrative SMS. Left the school contact details, BR/NIC, date and authorized signatory fields editable.
- Checked the Text.lk Sender ID guide and rendered and visually reviewed the one-page Word letter. Application checks were unnecessary for this document-only change. The school needs to confirm the proposed Sender ID, complete the letterhead and registration details, sign the letter and submit it to Text.lk for approval.

## 2026-12-07 | Text.lk Sender ID options

- Prompt: suggest suitable Text.lk Sender IDs for Ruwansiri Driving School after drafting the authorization letter.
- Recommended Ruwansiri and suggested RuwansiriDS, RuwansiriLK and RuwanDrive as alternatives. Checked all four lengths against Text.lk's 11-character limit. No application or letter edits were requested. Final selection and provider approval remain pending.

## 2026-12-07 | Additional Text.lk Sender ID ideas

- Prompt: suggest more SMS Sender IDs for Ruwansiri Driving School beyond the first shortlist.
- Checked the lengths of additional candidates. Recommended RSDriving as a short alternative that signals driving. The letter and application required no changes. Final choice and Text.lk approval remain pending.

## 2026-12-07 | Formal Text.lk request letter revision

- Prompt: make the existing Text.lk request letter more formal and appropriate.
- Saved a separate editable Word revision outside the repository. Retained Ruwansiri as the proposed Sender ID and clarified registration authorization, the relationship to the school name, transactional exam and retest use, and the school's responsibility for messages.
- Rendered and visually reviewed the revised one-page letter. Application checks were unnecessary. The school must complete the letterhead, date, BR/NIC and signatory fields, then sign and submit for provider approval.

## 2026-12-07 | RDS Alerts Sender ID assessment

- Prompt: assess RDS Alerts as a possible Text.lk Sender ID. Verified that it is 10 characters including the space. The initials can be explained in the authorization letter, while the word Alerts is generic and provider acceptance of the full name is unverified. No letter or application changes requested. Final selection and Text.lk approval remain pending.

## 2026-12-07 | RuwansiriDS selected for Text.lk

- Prompt: use RuwansiriDS as the Sender ID. Saved an editable Word revision outside the repository with the ID in the request and table, and explained that DS stands for Driving School.
- Confirmed the ID is 11 characters and visually reviewed the one-page render. Application checks were unnecessary. Letterhead details, date, BR/NIC and signature remain for the school to complete before submitting for Text.lk approval.

## 2026-12-09 | Practical curriculum by vehicle class

- Prompt: replace the practical-training checklist with the supplied 14 topics, from exterior and interior vehicle inspection through the trial test route. Allow admins to configure which topics apply to each vehicle class.
- Added migration 021 and an owner-only curriculum editor under Training. It supports adding, renaming, removing and reordering topics per Pricing vehicle class. Normalised the supplied labels for spelling and readability. Chose the full list for CE as the initial default. Other classes start with ten general topics and can add gas filling, trailer attachment and detachment, leveling, and loading and unloading from the supplied list.
- Instructor completion uses the booked class’s curriculum and keeps its illustrated multi-select. The API checks the submitted topics for that class under a shared catalogue lock. Owner edits create audited revisions and reject stale saves. Students see a checklist for each class in their purchased package. Completed sessions keep their recorded topic labels.
- Applied migration 021 locally and verified the practical training suite against disposable MySQL, including persistence, stale edits, class-specific validation, and the preservation of completed booking labels after edits. Updated the suite’s fixture setup to apply the existing cashier migrations it depends on. Chrome at 390 px verified the owner editor and student view, and direct API checks confirmed instructors cannot access or update the editor. Updated README, architecture, scope and security docs. No deployment was performed.

## 2026-12-09 | WegaGPS fleet and lesson tracking with placeholders

- Prompt: prepare WegaGPS before the key arrives, use MapLibre with OpenFreeMap, provide owner and branch-scoped live vehicle maps with ignition styling and headings, expose vehicle routes and summaries with tracked odometer, and show lesson routes and speed/distance summaries to authorised owners, instructors and students. Add useful related features after the requested five.
- Read the supplied WegaGPS API through its published HTML and checked the cookie-based WebSocket approach against Traccar's API documentation. Added the disabled-by-default API token placeholder, bounded server-only provider adapter, reconnecting live feed, and migration 022 for historical vehicle-tracker mappings, latest valid positions and cumulative distance. Mapping changes are owner-only and audited. The fleet registry uses GPS mileage once a counter is available, with the original odometer as the initial baseline.
- Added the live GPS workspace with MapLibre and OpenFreeMap Liberty tiles, owner branch filtering, branch staff scope, direction markers, engine-on/engine-off/unknown states, stale and moving filters, tracker directory and link editor, vehicle history with date range and provider summary, trips, stops, event and available sensor panels. The lesson archive and session links use recorded attendance timestamps, expose speed and distance and enforce ownership/assignment before any provider lookup. Group lessons can share a vehicle trace. Added stale/offline and no-fix indicators plus trip and stop duration summaries.
- Applied migration 022 locally. Lint, build, type checks and whitespace checks passed. Four GPS tests covered position normalization, documented report filters and partial failures, mocked cookie-authenticated WebSocket ingestion, role boundaries, odometer progression/relinking and lesson calculations against disposable MySQL. Chromium at 390 px verified local API access, the disabled state, ignition pins and a rendered route over the actual OpenFreeMap basemap using fictional telemetry. No live WegaGPS credentials, installed tracker data, provider permissions or production deployment were verified. Provider-specific sensors and report coverage will be confirmed at activation.
- Updated README, architecture, scope and security documentation. Added MapLibre GL and direct WebSocket dependencies for their respective workspaces.

## 2026-12-09 | My location on tracking maps

- Prompt: show the signed-in user's current location on the map.
- Added the MapLibre **My location** control to the shared fleet and route maps. On activation and browser permission, the map shows a blue position marker and accuracy circle. Users can toggle it off. Automatic fleet framing defers to active location tracking. Location is processed in the browser, without app uploads or persistence, and works independently of WegaGPS. Updated the security notes.
- Verified lint, build and type checks. Chromium at 390 px with a simulated GPS position confirmed that the marker appears only after activation, accuracy is displayed, toggling off clears the marker, and no app API request contains the location. Physical device GPS and production were not tested.

## 2026-12-09 | Suggested GPS enhancements

- Prompt: suggest more features for the current GPS tracking workspace.
- Reviewed the current tracking implementation and project scope. Suggested a handover exception queue, mileage-based maintenance reminders, lesson-window pickup tracking, branch geofences, route playback and branch utilisation reporting. These are proposals only. Live GPS-dependent features still require provider verification.

## 2026-12-09 | Text.lk SMS centre and operational notices

- Prompt: implement the Text.lk integration with credential placeholders, automated registration, reminders, notifications and alerts, and an admin action for messages to registered students or arbitrary selected phone numbers.
- Reused the Text.lk Bearer API adapter and DMT reminder workflow. Added migration 023 for audited, idempotent custom sends and a durable operational outbox. Implemented notification hooks for registration, payment receipt, practical booking changes, exam record updates and licence issuance, plus workers for upcoming lessons and due instalments. The opt-in GPS movement alert checks for a recent moving fix without an approved handover or active lesson and targets owners with approved mobiles no more than once per vehicle and day.
- Added the owner-only SMS centre with student search, other Sri Lankan mobile numbers, templates, deduplicated review, a separate send confirmation and a masked outcome history. Chose a 50-recipient batch cap and explicit automation toggles. Pending notifications expire, changed contacts or schedules can be skipped, and uncertain provider outcomes are held without retry. Kept Text.lk placeholders and disabled live sending in the local environment. Updated README, architecture, security and scope.
- Applied migration 023 locally. Passed lint, build, type checks and Text.lk adapter tests. Disposable MySQL with a simulated gateway covered recipient confirmation, concurrent retry deduplication, durable notification writes and rollback, provider outcomes and registration, instalment, practical and fleet messages. Chrome at 390 px and the local API verified the owner-only preview/history, rejection of sends while disabled, and manual/registered recipient deduplication. No real SMS was sent. Activation requires a real token, approved sender ID and verification of the enabled notice categories.

## 2026-12-09 | English, Sinhala and Tamil interface preferences

- Prompt: make the whole system available in Sinhala, English and Tamil and let every user change language at any time from Settings.
- Added migration 024 for both account tables and a validated, session-bound language update in the account settings API. Existing accounts default to English. Appearance responses carry the saved preference so it carries across devices.
- Added the shared web translation catalogue, document language handling, Sinhala and Tamil font fallbacks, a language switcher in both Settings paths, and a browser-local selector on shared sign-in. Applied translations to shared desktop and mobile navigation, settings, sign-in, and selected headings, labels and actions across learner, staff, registration, fleet, training, pricing, POS, GPS and messaging screens. Kept theory content and mock exams tied to the registered medium. Updated README, architecture, scope and security.
- Applied migration 024 to local MySQL. Lint, production build, TypeScript checks and whitespace checks passed. Chrome on a 390 px viewport verified Tamil and Sinhala on sign-in and retention on reload. Local browser and API checks verified authenticated Settings switching and reload for owner, front desk, instructor, main office and student accounts, rejected an unsupported locale, and restored each account's original preference. The API returned 401 without a session.
- English fallback remains in detailed workflows, backend validation, print layouts and outbound delivery templates. Full localization requires a screen-by-screen catalogue and translation pass for these surfaces. No production deployment was performed.

## 2026-12-10 | Local application run

- Prompt: run the application locally.
- Confirmed the existing local web and API processes on ports 3000 and 3001. Reused the running services. The login, staff and student pages returned HTTP 200, and the protected staff settings endpoint returned HTTP 401 without a session. No application code or environment settings changed.
- The API readiness check also confirmed MySQL and Redis connectivity. The active web URL is http://localhost:3000/login.

## 2026-12-10 | Expanded Sinhala and Tamil translation coverage

- Prompt: the language selector leaves some text in English. Translate every text surface.
- Audited UI source and visible local screens. Expanded the shared Sinhala and Tamil catalogue for registration, document checklists, POS, receipts, ID and print screens, fleet and handover, GPS, pricing, DMT, SMS centre, dashboards, settings, and practical training. Connected translated text to form labels, placeholders, accessibility labels, selected status and error messages, role workspaces, and practical lesson topics. Localized practical calendar labels in Sri Lanka time.
- Kept machine values, original operator-entered data, and the assigned theory medium independent from the displayed language. In particular, translated registration options submit the original API values.
- Remaining work includes dynamic messages that fall back to English, authored dashboard-light explanations, some seeded data labels and automated outbound templates. No migration, production deployment, or SMS send was part of this change.
- Lint, production build, TypeScript and diff whitespace checks passed. Local Chromium at 390 px verified English, Sinhala and Tamil labels in the registration form and confirmed that translated sex options retained their original values and custom-field behavior. Opened the payment workspace in all three languages. Also inspected rendered Tamil text across 11 owner and practical student routes and restored the demo account preferences after testing. The browser checks did not exhaust modal, error, print or provider states.

## 2026-12-10 | Complete translation requirement restated

- Prompt: translate every text surface, with nothing left untranslated. Inspected the remaining dashboard guide and registration, booking, exam, instalment and fleet notification paths. The guide still returns English descriptions, and outbound messages still render English templates. No translation code changed in this investigation.

## 2026-12-10 | Free translation options for future entries

- Prompt: identify free translation plugins or services that can translate new entries without requiring an administrator to write every translation.
- Verified from provider documentation that Azure Translator supports English, Sinhala and Tamil and offers up to 2 million characters per month on F0. Google Cloud Translation offers a monthly credit equivalent to the first 500,000 characters under standard NMT pricing. A free-tier service still requires credentials.
- Proposed generating and storing translations when an administrator publishes eligible content, retaining the original and allowing corrections. Suggested keeping private student and staff records out of the translation service and using reviewed catalogues for interface and safety-critical material. Provider selection and credentials are pending. No provider was activated, and no app data was sent.

## 2026-12-10 | Open-source translation options

- Prompt: identify open-source translators suitable for generating future English, Sinhala and Tamil content.
- Verified MADLAD-400 3B MT lists all three languages and uses Apache 2.0. Found Helsinki-NLP OPUS-MT English-to-Sinhala and English-to-Tamil multilingual checkpoints as a two-model alternative. Meta NLLB-200 uses a noncommercial license. The standard LibreTranslate model list did not establish coverage for this language combination.
- Recommended evaluating a self-hosted MADLAD worker on school terminology and saving its translations once per content revision. Self-hosting has hardware and operating costs even without an API subscription. No model was installed or benchmarked. Selection and representative quality checks remain pending.

## 2026-12-10 | CPU VPS sizing for translation

- Prompt: determine whether the open-source translation options need a GPU VPS or can run on a small CPU VPS.
- Verified CPU INT8 guidance in CTranslate2, original OPUS-MT weights of about 305 to 308 MB per English-source checkpoint, and a published MADLAD-400 3B INT8 weights file of about 3 GB. Estimated 2 vCPU and 4 GB RAM for a dedicated OPUS-MT trial and 4 vCPU and 8 GB RAM for a dedicated MADLAD trial at low concurrency. These are starting configurations rather than measured requirements. Keep translation outside the admin request and save the outputs to MySQL.
- No infrastructure purchased or changed. Actual translation quality, latency, and peak memory on the chosen host remain to be measured.

## 2026-12-10 | SMS centre redesign

- Prompt: improve the owner SMS centre shown in the screenshot, including its browser-default inputs and buttons.
- Reworked the SMS workspace with styled full-width inputs, template buttons, highlighted recipient rows, clearer review and delivery status, and a compact history switcher. The composer uses two columns on desktop and stacks on mobile. It retains the current draft and recipients while viewing history. Added Sinhala and Tamil strings for the delivery flags and unavailable mobile state.
- Passed lint, production build, TypeScript and whitespace checks. Local Chrome at 390 px and 1440 px verified responsive layout, recipient selection, template use, history switching, draft retention, gateway preview, and disabled confirmation. No live SMS was sent.

## 2026-12-10 | Generate a WegaGPS API token

- Prompt: explain how to obtain the API key from the WegaGPS username and password using the provider documentation.
- Retrieved the current documentation and checked its authentication table and Session routes. The API key is the plain-text token returned by authenticated POST /session/token. The form accepts an optional expiration. Confirmed the integration uses WEGAGPS_API_KEY as the bearer token and enables the provider through WEGAGPS_ENABLED.
- Provided a local Terminal command that prompts for the password, plus a read-only device-list verification. No credentials were collected, no authenticated provider request was made, and no environment settings were changed.

## 2026-12-10 | WegaGPS token generation and local activation

- Prompt: generate a WegaGPS API key using the supplied login. Used the documented authenticated token endpoint through macOS curl with certificate verification. Saved the resulting token in a private local file. Verified that it can read seven trackers. No login details or token are recorded here.
- Follow-up prompt: install the token in the application, activate WegaGPS and test the integration. Enabled the provider in the ignored local API environment file, checked migrations and restarted the local API.
- Live testing found that the provider sends a null geofence list on otherwise valid fixes. Updated the provider parser to accept null and added a regression check. API build, all four GPS tests and whitespace checks passed. Live calls verified seven trackers, two latest fixes, one reported ignition state, a successful authenticated WebSocket upgrade and a 24-hour report with 734 route points and available summaries, trips, stops and events. Local browser verified owner tracker discovery and the API enforced front desk branch scope and rejected tracker discovery for front desk.
- The local fleet has two records and no assigned trackers. Neither record matched a provider tracker name by normalized plate. No assignment was guessed. Actual map markers, odometer accumulation and real lesson routes remain dependent on confirmed tracker-to-vehicle assignments and a completed lesson after linking. No production deployment was performed.

## 2026-12-10 | Show unregistered WegaGPS trackers on the live map

- Prompt: diagnose the empty live map, register WegaGPS vehicles where possible and fix any other issue.
- Confirmed the map previously required a registered vehicle and tracker assignment. The local fleet contained two test records without links. The live provider had seven trackers, two with position fixes, and no exact plate match to the local fleet. The provider lists the same plate label twice and does not provide confirmed branches, vehicle makes, models, licence classes, fuel types or opening odometer readings.
- Added an owner-only unlinked tracker layer to All branches with selectable markers, tracker IDs, last fix times and a Fleet registration link. The WebSocket stream stores a bounded in-memory snapshot. Branch views exclude unlinked trackers. Kept fleet registrations and tracker assignments untouched pending verified details. Updated architecture and security notes and added Sinhala and Tamil UI copy.
- Restarted the local API. Verified two actual markers in Chrome and all seven tracker entries in the owner API, with unlinked data excluded for branch staff and branch-filtered owner views. All four GPS tests, lint, build, type checks and whitespace verification passed. Fleet registration and tracker assignment await verified vehicle details and confirmation for the duplicate plate label.

## 2026-12-10 | Link directly from unlinked WegaGPS tracker cards

- Prompt: add a linking action to the unlinked tracker list shown in the screenshot.
- Added an owner-side **Link tracker** button on each card. The pairing panel identifies the selected tracker by name and provider ID and lets the owner choose a registered vehicle. Successful pairing refreshes the list and selects the resulting vehicle.

## 2026-12-10 | Register-and-link and replace existing tracker

- Follow-up prompt: register a tracker as a new vehicle or use it to replace the tracker on an existing vehicle.
- Reused the fleet registration form, with a suggested plate from the provider label and an explicit branch selection. The owner enters verified fleet fields. NestJS validates the class and provider tracker and writes the vehicle and first assignment together in a transaction. An existing tracker requires explicit confirmation tied to its ID. The server checks the expected active ID under lock, preserving assignment history and the odometer baseline. Added translations for the new actions and documented the workflow.
- Local MySQL fixture tests verified owner-only registration, successful combined registration and linking, rollback on duplicate assignment, and rejection of a stale replacement. Real vehicle registrations and pairings await the owner’s selection of the correct vehicle details.
- Lint, production build, TypeScript checks and diff whitespace checks passed. Chromium at 390 px used live tracker cards with intercepted write requests to verify replacement confirmation, prior tracker ID submission, suggested plate, branch selection and registration form payload. Restarted the local API and confirmed startup. No real pairings were changed by the tests.

## 2026-12-10 | Audit WegaGPS data coverage

- Prompt: identify data exposed by WegaGPS that the application does not yet fetch or show.
- Compared current provider documentation with the NestJS field parsers and reports and the portal map and telemetry views. Identified geofence shapes and visits, event context, device metadata and health, extra attributes, richer trip replay and multi-device reports, exports, provider-side configuration data and optional camera streams.
- Read-only live checks confirmed four geofences and 22 supported notification types. The account returned empty groups, drivers, maintenance, calendars, notification rules and computed attributes, and no geofence visits for the one device/day sampled. A latest-position sample exposed additional tracker attributes beyond the app allowlist. No cameras or command operations were tested, and no provider or app data was modified.

## 2026-12-10 | WegaGPS account-specific feature shortlist

- Prompt: compare the missing WegaGPS features against the connected account's actual access and list features it can support.
- Live read-only checks confirmed seven tracker records, three latest position fixes at the time, four readable geofences, and successful seven-day geofence report reads across all seven devices with no visit rows. A 24-hour multi-device report returned three summary rows and 348 events. Individual event detail returned HTTP 200. Combined reports and CSV, KML and GPX endpoints returned HTTP 200. The summary spreadsheet returned valid ZIP-based output. The notification catalogue listed 22 types, while notification rules, groups, drivers, maintenance, calendars and computed attributes were readable but empty.
- Proposed geofence maps and visit history, event inspection, replay, fleet reporting and downloads, and device health. Provider-side writes, video and command access were outside verification. No settings, records, or implementation changed beyond this log entry.

## 2026-12-10 | Investigate locations that appear frozen

- Prompt: location is not updating. Checked the provider latest-position feed, timestamp ages and active application tracker assignments. Found no active fleet assignments. The owner map was displaying unlinked provider trackers, including old fixes. A provider sample also included one explicitly invalid fix, which the parser excludes.

## 2026-12-10 | Verify live API communication and expose freshness

- Follow-up prompt: API is not communicating live. Direct live observation received 10 WebSocket frames in 18 seconds, including five reported position rows and four valid normalized rows. The app recorded a live update and the provider and application later agreed on their two valid latest fixes, both stale. A subsequent short app polling window had no newer fixes or coordinate changes.
- Added the last live receipt time for the owner’s All branches view, per-vehicle and tracker fix times with seconds, a stale label, and an immediate refresh when returning to the tab. Continued rejecting invalid fixes. Updated translations and architecture notes.
- Restarted local NestJS. Lint, build, TypeScript, whitespace and all four GPS tests passed. Chromium verified that a newer position supplied on the next API refresh updates both the timestamp and marker without a page reload, using a controlled response because no newer coordinates arrived during the browser observation. A valid position from a moving device is needed to witness another real marker movement.

## 2026-12-10 | WegaGPS data parity audit

- Prompt: investigate discrepancies with WegaGPS and correct them individually. Compared the provider's device list, current-position feed, position-by-ID data, and identical-window route, summary, trip, stop and event responses with the application.
- Fixed offline last-known positions omitted by the provider's general snapshot by looking them up using device position IDs. Four offline trackers regained stale map pins. Separated last contact from fix time. Continued excluding invalid GPS coordinates. Matched vehicle average and maximum speed to provider summary values when available, kept lesson speed sample-based, disclosed truncated report lists, and flagged negative provider trip distance or average speed without fabricating replacements.
- Identical-window live comparison matched distance, average and maximum speed, engine time, and trip, stop, event and valid route counts across all three reporting trackers. The sampled routes contained 1,184 and 914 valid positions, plus a third dataset with 125 invalid positions and no valid ones. Confirmed live stop duration and engine counter values against timestamp differences.

## 2026-12-10 | Six GPS tracking and reporting features

- Prompt: implement the prior feature shortlist and verify it deeply. Added named geofence boundaries, last-known-position zone filters and visit history. Added a filterable event timeline, route replay and map jumps for events with matched positions and stops with coordinates. Added branch-filtered linked fleet activity, tracker health, owner tracker history and XLSX/CSV/KML/GPX downloads. Existing lesson authorization applies to lesson replay and telemetry. Owner-only provider reads validate account membership and trim the report window. Updated README, architecture and security notes.
- Local Chrome at 390 px exercised zone selection, tracker history, replay, event filtering, fleet activity and tracker health. Live API returned 7 trackers, 4 offline pins and 4 geofences. A report used over 1,100 actual route samples, and all four downloads were checked. Verified front-desk requests to five owner-only surfaces returned 403. Lint, build, type checks and six GPS tests passed.
- No local vehicles have tracker links, so live Fleet activity showed its empty state. Linked activity, lesson scope and positive geofence intervals were verified with fixtures. WegaGPS returned zero geofence visits in the live sample, and negative source trip readings cannot be reconciled to a real measured distance. No production deployment or fleet data mutation was performed.

## 2026-12-10 | Import and verify the current WegaGPS fleet

- Prompt: register current WegaGPS vehicles, allow their details to be completed or edited later, and retry live checks previously limited by unlinked vehicles and empty geofence visit data.
- Added migration 025, an audited owner-only import, and owner vehicle editing for registered and unassigned records. Imported vehicles keep unknown branch, make, model, class, fuel and opening odometer blank. A completed record enters branch workflows only after the owner chooses its branch and saves the verified details. Linked mileage deltas can accumulate pending an opening reading.
- Applied migration 025 locally and imported the current provider snapshot. The previous duplicate tracker label was absent from that snapshot. Created and linked seven vehicle records, with no ambiguity in the current labels. A repeated import created and linked zero records. Front desk access to unassigned records returned 403, and its GPS results excluded them.
- Verified six actual map positions, seven linked rows in Fleet insights and provider activity for two in the tested window. Retested tracker reports and all four exports, including a live route with 1,338 samples. Chrome at 390 px verified the registered markers, linked activity and editable unassigned registration with a blank odometer. Six GPS tests verified import idempotency, duplicate-label handling, branch isolation and completing a vehicle with the correct baseline. Lint, build, type checks and whitespace checks passed.
- Retried geofence visit history across all seven trackers and four provider geofences for 28 days. WegaGPS returned zero visits. Positive visits remain verified with fixtures. Real lesson telemetry still requires branch details and a completed lesson on a linked vehicle. No branch, odometer or lesson data was invented.

## 2026-12-10 | Consistent form styling on direct route loads

- Prompt: fix form fields and other controls with inconsistent styling, in the context of the new fleet and GPS screens.
- Found common office field, form grid, button and list rules in the registration route stylesheet. Moved shared rules into a stylesheet loaded by the root layout and kept registration-specific rules in their route. Styled compact GPS forms and replay input and improved layout in the pending vehicle list.
- Chrome verified GPS tracking, pending fleet editing, staff settings and the payment desk at 390 px and 1440 px by opening each route directly. Checked input height, borders, label layout, secondary controls and page overflow. Lint, build, TypeScript and whitespace checks passed. No backend or vehicle data changed.

## 2026-12-10 | WegaGPS coverage comparison, analytics and fleet audit

- Prompt: explain the difference between provider data and app coverage, add analytics in text and graphs, provide an audit model, and suggest useful improvements.
- Reviewed documented resources against the GPS parser, reports, health and authorization. Retested read access to provider audit and server statistics. Both returned permission-related HTTP 400 for the current account. Provider events remain separate from the authenticated app action trail.
- Added Fleet Insights totals, reporting coverage, date window and per-vehicle charts for distance, engine time, trips and stops. Missing values are excluded and partial totals are labelled. Added the owner-only Fleet audit tab, cursor pagination and migration 026 for typed change details in existing audit records. New tracker link changes record before and after IDs. New vehicle edits record before and after fields in the same transaction. Existing entries remain visible with their recorded actor, action and time, without fabricated details.
- Applied migration 026 and restarted the local API. Chrome at 390 px rendered 14 existing audit entries and charted the two vehicles with distance data out of seven linked vehicles. Verified chart metric switching and staff access restrictions. Lint, build, TypeScript, whitespace and six GPS tests passed, including before/after persistence. No live vehicle was edited for testing.
- Pending enhancements include persistent anomaly review, service due forecasts, branch utilization trends and reconciliations with provider events. Provider server logs, commands, video and raw unscreened I/O are outside current display and/or require separate access checks.

### 2026-12-10 — WegaGPS diagnostics, trends, and scheduled reports

- Request: implement the identified WegaGPS gaps covering raw device and network readings, event details, diagnostics, geofence history, multi-day trends, report delivery and provider administration.
- GPS adapter, stream, service and staff workspace now expose allowlisted I/O, device and network summaries, additional event fields, owner-only capability checks, and three- and seven-day text and chart trends with coverage. Historical geofence results continue to reflect the provider's available visits. New interface labels include Sinhala and Tamil.
- Migration 027 and the GPS worker add opt-in daily in-app delivery for the prior complete Sri Lanka day. Delivery is deduplicated and retries incomplete provider responses. Schedule changes are recorded in Fleet Audit. Updated the architecture, security, and operator guidance.
- Verification: `npm run check` and all six GPS tests passed. The local migrated API returned health for seven trackers and served the trend, schedule and capability endpoints. At 390px the staff tracking page loaded the trend and showed scheduled reports without horizontal overflow. Front desk requests to schedule and capability endpoints returned 403. Scheduling remains disabled on the local account.
- Provider verification: server audit and statistics were denied, one reporting tracker exposed six command types, and all seven channel-1 playlists contained no video segments. Previous 28-day geofence checks returned no visits. Populated visit and video playback verification depend on provider data. Provider camera playback, command dispatch, and email report delivery were not implemented.

### 2026-12-10 — Stops and events on the per-vehicle live map

- Request: show stops and relevant GPS events on the map with a vehicle-by-vehicle filter.
- Updated the tracking workspace, map, GPS data formatting, styles, interface translations and README. Selecting a vehicle focuses its current position and maps its recent stops and events with GPS coordinates. Added time and event-type filters, marker details, and counts. Returning to All vehicles clears the history pins. The map reuses the existing authorized vehicle and owner tracker report endpoints, with no changes to access rules or persistence.
- Verification: project lint, build and type checks passed. A live vehicle report returned one stop and four events. A 390px Chrome smoke check used controlled report data to verify both marker types, exclusion of events without coordinates, event filtering, marker details and returning to the fleet view without horizontal overflow. Historical pin coverage depends on provider coordinates.

### 2026-12-10 — Live stop pins missing from the map

- Request: determine why stops were absent from the selected vehicle map and fix the issue.
- Confirmed the live provider returned stop coordinates as `latitude` and `longitude`. The GPS adapter expected `lat` and `lon` and discarded the real fields. The adapter now normalizes and validates both coordinate formats and keeps stops without usable coordinates in reports.
- Updated the GPS report regression fixture for provider coordinates, alternate field names and invalid coordinates. Project checks and all six GPS tests passed. Restarted the local API and confirmed a live stop rendered as a map pin and opened its details at 390px. No migration or provider-side change was needed.

### 2026-12-10 — NA-8252 last-reported location

- Request: reconcile NA-8252 appearing on WegaGPS with its missing location in the local app.
- Verified that the vehicle was linked, unassigned, and visible to the owner. The provider's explicitly referenced last position had coordinates but was flagged invalid, and the tracker was offline. The stream now keeps an in-memory, map-only fallback for linked vehicles without a verified stored fix. The API suppresses speed, ignition and sensors for the fallback, and the UI labels it unverified in English, Sinhala and Tamil. No assignment was changed.
- Updated architecture and GPS regression coverage. Project checks and all six GPS tests passed. Restarted the local API and verified NA-8252's pin and unverified label in Chrome. A live location still depends on the tracker sending a valid fix.

### 2026-12-10 — Usability recommendations for users with limited computer experience

- Request: suggest ways to make the platform easier to use across all roles, especially for people with limited computer experience.
- Reviewed the current workflow documentation and recommended role-specific next actions, plain-language statuses across English, Sinhala and Tamil, guided scanning, clearer payment confirmation, and testing everyday tasks with real users on their own phones.
- Recommendations only. No application changes or usability sessions were performed.

### 2026-12-10 — Guided daily workflows for all roles

- Request: implement the proposed low-computer-literacy improvements for students, instructors, front desk, main office and owners.
- Student Home now prioritizes study or booking, shows a direct digital ID action and links the next appointment to its booking. The instructor home links to today's lessons and checkout. Lesson attendance provides start/finish scan labels, camera retry and a named confirmation.
- Front desk home links to student search, registration, payments and ID scanning. Migration 028 adds one private application draft per staff member and branch, with resume, discard and submission cleanup. Payment checkout presents the outstanding, collection and remaining amounts before recording.
- Main office has branch-scoped document, exam, result and licence queues with contextual actions and a case or exam update timestamp. Owner Home shows overdue instalments, vehicles out and tracker exceptions with links to filtered views. Payment and handover destination pages retain their branch selectors when launched from the all-branch overview. Added Sinhala and Tamil labels, and updated README, architecture and security guidance.
- Applied migration locally and restarted the API. Project lint, build, type and whitespace checks passed. Local API exercised all four DMT filters and overdue payment listing. Chrome at 390px checked both student stages and all four staff roles, restored a saved test draft after reopening and removed it, and verified that payment review made no charge request. Hardware QR scan and final live payment were not exercised.

### 2026-12-10 — Employee check-in and check-out without IoT

- Request: recommend a way for employees to record arrival and departure without IoT.
- Proposed a staffed branch scanner using the existing employee digital ID and a regular phone or computer camera, with a self-service rotating branch QR as an optional later workflow. Keep employee timekeeping distinct from lessons and vehicle handovers. Record server timestamps, employee, branch and recording officer, and use audited corrections for missed scans.
- Requirements discussion only. No application changes or attendance tests were performed.

### 2026-12-10 — Dedicated branch attendance phone

- Clarification: the owner will provide a dedicated phone at the office. Employees will use that phone to scan their own employee IDs for check-in and check-out.
- Proposed an owner-paired, branch-bound kiosk with explicit Check in and Check out buttons, short confirmations, duplicate and missing-punch handling, device revocation and private attendance history. The kiosk uses the existing digital or printed QR and exposes only attendance actions. A copied ID can still be presented at an unattended kiosk.
- Requirements discussion only. No application changes or device tests were performed.

### 2026-12-10 — Employee and student attendance responsibilities

- Clarification: front desk staff, other employees and instructors use the dedicated branch phone to scan their employee ID for work attendance. Instructors scan a student's digital ID to record lesson attendance from their own portal at the vehicle or lesson location.
- The office phone accepts employee IDs only. Student scans follow the assigned booking and the existing lesson start and completion workflow, with no office-phone or vehicle-location requirement.
- Requirements clarification only. No application changes or attendance tests were performed.

### 2026-12-10 — Employee access tied to attendance

- Clarification: front desk, other staff and instructors must check in by scanning their employee ID at the branch kiosk before using operational features. Check-out immediately locks operational access, including existing sessions. Admin access is exempt and admins do not clock in or out. Student access and student lesson attendance remain separate.
- The attendance gate should be enforced by the API, with an attendance status screen and sign-out available while locked. Kiosk authentication remains separate so an employee can always check in to unlock access.
- Requirements clarification only. No application changes or attendance tests were performed.

### 2026-12-10 — Branch kiosk and attendance-based staff access

- Request: implement employee check-in/check-out and the work-access lock. Create the requested attendance-only login on the local system. The branch phone scans staff IDs, student IDs stay with instructor-led lessons, and the owner is exempt from work attendance.
- Migration 029 adds branch-bound kiosk credentials, separate sessions and employee shifts. Staff API authorization checks the open shift on every protected request. The lock screen keeps the employee ID and sign-out available so staff can check in. Kiosk scans verify the employee's branch, reject owner and student IDs, and serialize duplicate or simultaneous punches. Owner attendance pages show recent shifts and can sign out configured phones. Staff can see their recent shifts during their shift.
- Provisioned the local kiosk against Test Branch, the demo front desk account's assigned branch, using the user-supplied credential through standard input. Updated shared login routing, staff and office layouts, attendance UI, Sinhala and Tamil messages, and the project guides. No credential was written to tracked files.
- Applied migration and restarted the local API. Project checks and the staff access tests passed with a disposable instructor. Chrome at 390px used a simulated camera feed containing the real demo employee QR to check in and out through the kiosk UI, then verified duplicate handling, the same staff session locking again, denied off-shift writes, owner exemption, student isolation and kiosk session revocation. A physical branch phone and HTTPS deployment were outside local verification. Local attendance history now includes completed demo test shifts.

### 2026-12-10 — Attendance kiosk visual redesign

- Request: redesign the attendance interface with a professional appearance and animations.
- Rebuilt the dedicated phone kiosk with a branch header, live Sri Lanka clock, two oversized shift actions, animated scan framing, clear saving and error states, and a timed success panel. The scanner frame is opt-in so existing lesson and vehicle scanners retain their layouts. Added reduced-motion support and translated the new labels.
- Project checks passed. Chrome verified the layout at 320, 390 and 1024px, the Tamil controls and reduced-motion behavior. A simulated employee QR camera feed verified both punch actions through the redesigned screen and confirmed the existing staff access lock. No backend or attendance rule changes. Physical phone verification remains pending.

### 2026-12-12 — Activating the approved Text.lk sender

- Request: explain how to connect the approved sender ID to the existing SMS integration.
- Verified the app's backend settings and Text.lk's Developers token instructions and v3 Bearer API. Provided manual test steps before enabling automatic messages. No configuration changes or SMS sends were requested or performed.

### 2026-12-12 — Local restart after Text.lk configuration

- Restarted the local web app and API after the user supplied Text.lk settings. The login page, API readiness and authenticated SMS centre returned HTTP 200. The running API reports Text.lk sending enabled and automatic notices, exam reminders and fleet alerts disabled. No live message was sent and provider delivery remains unverified.

### 2026-12-14 — Owner-only gateway diagnostics

- Request: show remaining SMS units, warn to top up at 100 or fewer, and give admins actionable Text.lk and WegaGPS errors without showing provider diagnostics to other roles.
- Added the owner-only Text.lk balance endpoint and SMS centre panel with expiry, a top-up link and classified sending failures. WegaGPS owner tracking now distinguishes live session rejection, connectivity, initial locations and database storage failures. Branch and lesson views retain generic availability messages. Updated localization, operator guidance, security documentation and adapter tests.
- Project checks, five Text.lk tests and six GPS tests passed. The running API returned five units on a successful live balance read and also encountered intermittent connectivity failures. Chrome verified the failure state, the 100/101 warning boundary and simulated GPS diagnostics. Signed-in, checked-in front desk could not read SMS diagnostics and received no diagnostic fields from the fleet endpoint. No SMS was sent and no provider outage was induced.

### 2026-12-15 — Run the project locally

- Started the web app and API in development mode. Verified the login page returned HTTP 200 and the API readiness check passed for MySQL and Redis.

### 2026-12-15 — Run the local project again

- Started the web app and API after confirming neither port was listening. The login page returned HTTP 200 and the API readiness check passed for MySQL and Redis.

### 2026-12-16 — Require only occupation in employment details

- Made occupation mandatory in the trainee application and backend validation. Office phone, office address, and additional out-of-district workplace details can be omitted. Project lint, build and type checks passed. A direct schema check accepted an out-of-district application with only occupation in its employment details and rejected missing or whitespace-only occupation. No test registration was saved.

### 2026-12-16 — Student login setup after payment

- Added owner and front-desk account provisioning to the learner payment panel after any recorded payment, including a deposit. The registration mobile is the username. Staff enter a temporary password of at least six characters. Migration 030 requires newly provisioned accounts to change it before accessing the portal, then sign in again. Added shared login instructions and translations.
- Applied migration locally. Project checks passed. Local API verification covered payment gating, duplicate provisioning, restricted first login, session revocation, rejection of the old password and successful login with the new password. The run created a local QA student and payment. Browser interaction was not tested.

### 2026-12-16 — Main Office student registration

- Enabled Main Office registration and application drafts within assigned branches, with a dashboard entry point. Payment collection, account provisioning and card issuance retain their existing role checks. Updated the registration permission test for Main Office and the occupation requirement.
- Verified a Main Office registration through the local API and confirmed that account provisioning returned 403 for that role. Project checks passed.

### 2026-12-16 — Clarify the student mobile warning

- Verified through the local account-status API that the saved registration matching the supplied mobile has a valid normalized username and a recorded payment. A different paid registration has a nine-digit personal number and triggers the warning. No records were edited.

### 2026-12-16 — Correct an invalid mobile from the Payments tab

- Confirmed the screenshot shows a paid registration with a nine-digit personal number and that the previously supplied valid number is saved under a different learner. Left both records intact because the correct number for the learner in the screenshot is unconfirmed.
- Replaced the dead-end warning with a prefilled correction form. Owners and assigned front desk can save a validated number before account creation. The branch-scoped update records a staff audit event. Added Sinhala and Tamil copy.
- Project checks passed. The live API returned the saved field for correction and rejected an invalid update. No learner records were changed during testing.

### 2026-12-16 — Student login SMS

- Sends the student login URL, personal mobile username, temporary password and password-change instructions through Text.lk after account creation. Existing accounts awaiting a first password change can receive a replacement from Payments. The replacement revokes old sessions and the payment panel displays the provider outcome. Temporary credentials are not stored in the SMS outbox.
- Project checks passed. A test gateway verified message contents, duplicate prevention, session revocation and uncertain-send feedback. No live credential SMS was sent. This local instance still uses a localhost login URL because no public student login URL is configured.

### 2026-12-16 — Moodle-style admin learning catalog and rich editor

- Request: add editable, publishable theory lessons, topics and categories, class-targeted practical materials and mock exams. Support manual authoring, HTML uploads, images and short videos while keeping existing student presentation. Follow-up requested studying Moodle's authoring flow and using a capable text editor.
- Reviewed Moodle's official course, editor and quiz authoring guides. Added the owner learning workspace, rich-text and HTML source editing, standalone HTML import, secure media uploads, draft and publishing controls, and question authoring, ordering and reuse. Authored theory and practical lessons use student-facing cards. Practical materials respect the registered vehicle classes and medium. Published papers use the existing exam timing and scoring with a snapshot per attempt. Documented usage and access controls.
- Applied migration 031 locally. Browser and API verification covered formatted authoring, draft visibility, HTML import and sanitization, category navigation and deletion, image access, video range responses, practical vehicle-class isolation and scoring an existing attempt after an exam edit. Removed temporary catalog fixtures after the check.

### 2026-12-16 — Move existing student learning content into the database

- Request: import existing hand-coded materials and mock exams unchanged, expose them to the owner for editing and deletion, and retain the learner styling.
- Migration 032 imports 54 theory, driving instruction and road-sign lessons, 15 mock exam papers, and the dashboard-light guide. Removed the corresponding runtime content files. Legacy lesson and paper numbering is preserved and existing mock attempts received original question snapshots. Existing illustration assets and the learner card, road-sign and dashboard layouts are reused.
- Verified all 70 entries against editor validation, the original student cards and guide against the admin data, and all three existing mock attempt snapshots in the local database. Browser verified the legacy lesson and exam editors. Verified edit and delete on temporary copies and removed them. Project checks, learning-content tests and whitespace checks passed.

### 2026-12-16 — Branch pricing and discount options

- Request: support shared prices where branches charge the same, individual branch prices where they differ, owner-only price changes, and discounts expressed as either a fixed amount or a percentage.
- Migration 033 adds branch package and hourly overrides and percentage discounts. The Pricing screen can edit the shared defaults, override amounts for a selected branch and return that branch to the shared price. Vehicle classes and package lesson counts remain shared. Pricing controls include Sinhala and Tamil labels.
- The registration form loads the selected branch catalogue and the API calculates and snapshots the authorized branch quote. The optional registration discount applies to training only. Percentage discounts round to the nearest LKR and configured fixed amounts are used exactly. A branch package edit advances the shared package revision to invalidate stale registration forms. Owner mutations are audited with branch attribution.
- Updated README, architecture and scope. Applied migration 033 to local MySQL and restarted the API. Verified readiness and the pricing page, lint, build, type checks and diff whitespace checks. Local tests used a disposable package and hourly rate to verify two branches, owner access, front-desk scope, fixed and percentage quotes, stale revision rejection, and resets. Chrome verified the owner branch selector, both discount controls and the hourly editor. No real learner registrations or payments were submitted as part of verification.

### 2026-12-16 — Owner HR and monthly payroll

- Request: build an owner-only HR and payroll workspace with configurable basic salary, hourly and daily rates, hours, and EPF and ETF rules. The project has no separate HR role. Added owner navigation, localized settings and review screens, staff pay profiles, month-based payroll rules and migration 034.
- Supports monthly, daily and hourly pay, employee workday overrides, unpaid breaks, overtime rates, recurring allowances and deductions, and documented adjustments for approved time, unpaid days, extra earnings, deductions and APIT. Kiosk shift calculations use Sri Lanka calendar boundaries. EPF minimums and employer-funded ETF follow official published guidance. The owner reviews the earnings bases and enters the APIT amount, including reviewed zero, per employee.
- Added transactional and revision-checked draft, finalization and payment recording, a private audit trail, frozen snapshots, downloadable payroll registers and printable payslips. Finalization requires a closed month and a freshly calculated draft with resolved exceptions. Payroll is one school-wide run per month. Bank transfer initiation, automatic tax computation and statutory filing are outside this implementation.
- Applied migration 034 to local MySQL and restarted the API. Unit and access tests passed. Chrome and the API verified a disposable hourly employee at 390px from approved payroll settings, a completed kiosk shift and APIT review through finalization, snapshot preservation after a pay edit, CSV download, payment recording and audit. Verified CSRF, unauthenticated and staff rejection, and repeated payment rejection. Removed the temporary employee and payroll fixtures.
- Final project lint, build, type checks and whitespace checks passed. The local HR page returned HTTP 200 and API readiness passed.

### 2026-12-16 — Owner finance cash book

- Request: add company-wide and branch finance covering every recorded inflow and outflow, including fuel, maintenance and other vehicle expenses.
- Added migration 035, the owner-only Finance workspace and navigation, cash, bank and clearing accounts, categories, manual income and expenses, receipt images, supplier bills and partial payments, learner receipt refunds, internal transfers, settlements, manual statement reconciliation, reversals, audit, charts and CSV.
- Projected existing learner checkout tenders, paid extra lessons, fleet costs, handover expenses and paid net payroll into the ledger. Linked handover and fleet expenses count once with receipt access. Fleet expense payment dates and accounts require owner confirmation. Branch attribution is captured on new fleet entries and backfilled from the current branch for historical fuel and completed maintenance. Account balance calculations begin on the opening date.
- Applied migration locally and in a disposable QA schema. Verified all operational finance sources, split tender, pending and settled costs, linking deduplication, partial bills, refunds, reversals, transfer balances, reconciliation, private receipts, CSV and a mobile posting. Finance stores a cash book and obligations, with bank feeds, accrual financial statements and statutory submissions outside this implementation.

### 2026-12-16 — Master local QA

- Request: test student account creation, every login role, student and staff workflows, forms, API boundaries, responsive phone layouts, Finance, HR and the existing WegaGPS data. Fix reproducible issues and report the full results. SMS excluded and no new map entries requested.
- Created test learners and staff in an isolated local schema with SMS sending disabled. Verified 153 API route boundaries without authentication, 358 responsive measurements across role and feature views, targeted browser and API workflows, financial posting and the payroll lifecycle. Tested existing WegaGPS live positions, all seven tracker histories, branch filtering, reports, downloads, map stops and events and geolocation. No map fixtures were added.
- Reduced WegaGPS aggregate report calls and added bounded concurrency after the initial timeouts. The live retest returned both reports at about 12 seconds. Updated drifted test fixtures. The first resize pass reported transient overflow that did not reproduce after waiting for layout. Kept the student layouts.
- Recorded test coverage, fixes and remaining limits in docs/QA_2026-12-16.md. Local lint, build, type and whitespace checks passed. Physical devices, browser engines other than Chrome, exhaustive field permutations and external settlements remain outside verified coverage.

### 2026-12-16 — Diagnose Text.lk sending failure

- Request: check why SMS sending is failing. The running owner diagnostics and direct authenticated provider balance read returned one remaining unit and an expiry of 1 December 2026. A request lacking a recipient and message reached send validation without sending a message. The previous sending failure was classified as authentication and could not be independently confirmed. Automatic notices are disabled in the local environment.
- Updated the gateway to interpret the returned Sri Lanka expiry format and the SMS Centre to display an explicit expired-credit warning. Specific credit and sender errors now take precedence over a generic forbidden response. Added a regression case for an expired balance with a remaining unit.
- Local lint, build, type checks and six SMS tests passed. Restarted the API and verified the live owner SMS Centre renders the expired-credit warning. Delivery still needs a live test after the account is topped up. No SMS was sent.

### 2026-12-16 — Approximate learner locations for marketing

- Question: can registration suggest an approximate area from the entered address, keep the original address wording, and give the owner a map export without Google Maps billing?
- Confirmed the existing MapLibre and OpenFreeMap stack can display the results. Suggested a local Sri Lankan town and locality lookup with staff confirmation, a separate locality reference on the registration, and an owner-only area count map and CSV. Public Nominatim disallows autocomplete and requests containing personal data.
- Feasibility review only. No application changes or location data tests performed. Implementation would require selecting a locality dataset and checking coverage for sample areas served by the branches.

### 2026-12-17 — Confirmed street-level learner pins

- Request: implement precise approximate learner pins for marketing while preserving the entered address and avoiding shared town-centre dots and Google Maps costs.
- Added migration 036, an optional registration pin picker, draft recovery, and owner-only map and CSV filtered by branch and registration date. Editing the address clears the pending or confirmed selection in the form. The original stored address and coordinates use separate records. The export contains branch, month and coordinates only.
- Added optional private Nominatim-compatible lookup with a Sri Lanka country filter and house/street-only results. It requires a configured endpoint. Local manual placement is available with the existing MapLibre/OpenFreeMap map. No public address lookup was enabled.
- Applied the migration locally and restarted the API. Verified mobile manual map placement, clearing the pin on address edits, preservation of the entered address, coordinate validation, retry consistency, filtering and CSV download with a disposable registration. Lint, build, types and whitespace checks passed. Live automatic lookup awaits a private geocoder.

### 2026-12-17 — Lightweight private geocoder options

- Question: how to enable address suggestions and whether a lightweight open-source plugin or service is available.
- Reviewed Nominatim's server requirements, the Sri Lanka OpenStreetMap extract and Photon. Explained using a Sri Lanka-only private Nominatim service with the current adapter and a local street index as a lighter alternative with reduced full-address capability. Advice only. No service was installed or benchmarked.

### 2026-12-17 — Lightweight local Sri Lanka address search

- Request: use a local lightweight index because the server is small. Added migration 037, indexed address phrase search with locality ranking and English road abbreviations, and offline OSM extraction plus atomic MySQL index import. Registered address handling and owner confirmation continue through the existing picker. The default search uses existing MySQL. Python and PyOsmium are used only for preparing data.
- Verified the Geofabrik Sri Lanka extract checksum and imported 84,297 aliases. The local MySQL table and index report about 26 MB. Restarted the API and verified authenticated house and street samples in about 22 ms and 11 ms respectively, no result for a Deniyaya-only query, and mobile browser confirmation while preserving the entered address.
- Lint, build, types and all three lookup tests passed. Updated README setup instructions, architecture, scope and privacy notes. No production server was accessed. The production database needs its own index import.

### 2026-12-18 — Conditional learner documents and evidence

- Request: let office staff select GS Certificate and Service Letter when applicable, and capture or upload evidence of the standard and conditional documents, alongside signed application pages.
- Added migration 038, optional application flags and draft fields, centrally derived document requirements, private evidence storage and branch-scoped upload/read endpoints. Updated registration, document checklist and DMT case UI, including Sinhala and Tamil labels. Main office can collect documents within assigned branches without extending cashier permissions. Existing physical-receipt entries are preserved and require evidence to clear the DMT missing-document count.
- Applied migration locally. Verified owner registration with both conditional requirements and without either, all six applicable evidence categories in the fixture, repeat submission, invalid page/image rejection, anonymous read rejection and DMT pending counts. Verified the mobile 390px document card and second attachment in Chrome. The camera control uses the browser environment-facing capture option and device gallery upload; physical camera hardware was not tested.

### 2026-12-18 — Registration with outstanding documents and payment notices

- Request: permit registration and even a small deposit before any documents arrive, avoid automatic account credentials on payment, send every payment a thank-you receipt with cumulative paid and remaining amount, and send a warm registration welcome immediately.
- Registration declaration confirmations and signature date can be pending; NIC issue date is optional. Documents continue to be collected through the existing checklist after registration. Login provisioning remains an explicit separate action. Registration and cashier transactions queue the welcome and amount/balance messages via the existing outbox. Extra-lesson credits also queue payment confirmation with cumulative payments and package balance.
- Verified unsigned registration through the local HTTP API and documents UI. In an isolated database with an intercepted SMS gateway, tested two payments, duplicate retry, receipt amounts and balances, no automatically created student account, and welcome notice delivery and deduplication.

### 2026-12-18 — Student lifecycle SMS notifications

- Request: automate payment deadline reminders, booking confirmations/rescheduling, DMT date/trial/retest updates and encouraging pass/fail or marks notices, plus other appropriate learner events.
- Extended existing outbox and DMT record workflow for scheduled or changed exam dates, removed dates, retests, pass/fail/absent/cancelled results, optional recorded marks, permit and paperwork updates, and lesson completion. Existing lesson confirmation, reschedule, cancellation, 24-hour reminder and licence issuance remain active. Added payment-plan update notices and a due-day reminder alongside the previous-day reminder. Reminder dispatch rechecks that the payment is still due. Updated SMS centre summary and owning documentation.
- Isolated fake-gateway SMS integration suite passed, including repeated worker runs, registration, two POS payments, exam dates and results/marks, retest, booking and reschedule, upcoming lesson, previous-day and due-day instalment reminders. No actual SMS was sent by verification fixtures. Enabled `SMS_AUTOMATION_ENABLED=true` in the private local API environment after tests, restarted both services and confirmed the authenticated SMS status reports gateway and automation enabled with exam reminders enabled. Login page returned HTTP 200. Final lint, build, typecheck and whitespace checks passed. No provider delivery was triggered by the verification tests, no physical camera test or production deployment performed.

### 2026-12-18 / 19 — Shared vehicles across branches

- Request: vehicles with no permanent branch assignment must be borrowable from any branch. Updated handover availability and checkout to include fully configured shared vehicles while validating the instructor's eligibility at the selected branch. The actual borrowing branch remains on the handover, QR approval, return and expense records. A single vehicle lock prevents double checkout across branches. Training assignment, availability and slot operations accept shared vehicles with cross-branch conflict locks. Incomplete imported tracker records remain unavailable until configured.
- Verified two branches sharing one vehicle, concurrent checkout rejection, QR release/return and branch isolation, cross-branch same-time booking exclusion, preservation of null assignment, and exclusion of an incomplete import in the isolated training suite. Owner HTTP checks confirmed the shared vehicle appeared in both branch handover lists. No real vehicle was changed.

### 2026-12-18 / 19 — Register new fleet vehicles

- Request: allow adding vehicles to the fleet. The owner could previously create vehicles only in the assigned branch view. Added Register vehicle to the unassigned view with a shared or selected-branch destination. Existing vehicles can be reassigned or left shared. Owner-only registration and edit remain enforced by the API. Assignment/class changes are blocked during active handovers or incompatible active/upcoming lessons. Updated relevant labels and documentation.
- Verified a disposable shared vehicle through authenticated HTTP, moved it to a branch and back, denied front-desk registration and removed the fixture and its audit records. Verified the owner vehicle form and shared destination in Chrome.

### 2026-12-18 / 19 — Repeated WegaGPS live session error

- Request: fix the repeated session-rejection warning on owner login. The old key returned HTTP 400 for the live session and HTTP 401 for the device directory. Consulted the provider's authentication documentation and generated a replacement token using the previously supplied credentials through its documented endpoint, with an explicit expiry of 18 December 2027. Saved only the token in the private local environment; credentials and token omitted here. New device and session calls both returned 200, with seven devices and a session cookie.
- Restarted the API and verified connected state with all diagnostics clear, seven trackers and seven vehicle positions. A fresh owner login also returned connected state. The provider token requires renewal at expiry or if revoked. No device, tracker pairing or provider account setting was changed.

### 2026-12-18 / 19 — Private learner feedback and owner review

- Request: students can submit complaints, suggestions and other feedback, identify related practical/theory/mock learning entries using a searchable dropdown, and receive replies from the owner only. Migration 039 adds private feedback threads and actor-attributed replies, immutable activity snapshots and review status. Student activity options come from their own conducted sessions, lecture progress and mock attempts. The owner has a school-wide inbox with learner registration, branch/contact/package information, contextual details and branch/category/status/search filters. Students can reply in their own conversation. Other staff and other students have no access. Implemented both responsive portal views and navigation links.
- Isolated tests verified linked lesson snapshot, cross-student denial, idempotent creation, owner reply and resolution. Authenticated HTTP verified owner-only inbox, front-desk denial, other-student denial and student-visible reply; temporary feedback and related audit rows were removed. Chrome verified the owner inbox and the student's searchable activity picker at 390 px.

### 2026-12-18 / 19 — Search and filter learner registers

- Request: add search and filtering to the learner registration page. Added parameterized server-side search by name, registration reference, recorded phone, NIC and initials, and class, medium, student-card and registration-date filters. The DMT queue and branch scope remain in effect, including while loading older results. Added responsive search controls and translations.
- Verified combined registration reference/class/medium/card filters and cross-branch isolation in an isolated schema, an authenticated no-match query, and Chrome search and filter controls. No learner data was changed.

### 2026-12-18 / 19 — Roadside expenses during vehicle handover

- Request: instructors must record sudden repairs, refuelling, tyre air/patch and other trip expenses. Existing receipt attachment workflow was extended with tyre inflation, puncture repair, towing and cleaning categories in migration 040 and card-style selection. Repair and maintenance linking recognizes the corresponding tyre categories. Every expense is attributed to its existing handover branch and appears in the finance projection unless linked to the matching fleet cost. Receipt evidence remains required.
- Tested a shared-vehicle puncture expense, stored receipt and branch visibility in the isolated handover test. Existing fuel and fleet-link checks passed. No actual expense was posted in the running database.

### 2026-12-18 / 19 — Front-desk practical notebook entry

- Request: front desk can transcribe instructors' paper notebook sessions, including multiple students, their individual start and end times, lessons, duration, scores and comments. Migration 041 tracks the entering staff member, submission hash and each related booking. Added Training notebook group form, searchable branch learner entry, optional existing session prefill, per-student time and duration, topic selection, optional score and comments. Existing bookings can be completed; new records create a past slot or join the matching slot and consume the learner's purchased allowance. Validations enforce authorized branch, instructor/vehicle class, written pass before actual lesson date, no conflicting sessions, no completed-record overwrite and atomic group save. The learner's normal training history and GPS route interval use the actual timestamps.
- Verified two students in one notebook group, duplicate retry, allowance consumption, wrong branch/instructor rejection and refusal to exceed allowance in isolated tests. Chrome verified the group form can add multiple student rows. No actual training session was changed in the running database.

### 2026-12-18 / 19 — DMT marks, custom records, evidence and SMS choice

- Request: capture marks alongside outcomes, add custom DMT records, attach evidence to each update and let staff choose whether to send an SMS. Added migration 042 with revision-associated snapshots, private evidence pages and date-specific SMS preferences. Examination and case workflows now opt in explicitly (default off) to immediate notices and new scheduled-date reminders. Custom DMT records contain title, date, notes and optional marks with up to three JPEG images and optional SMS. Existing automatic reminders for historically saved dates without a preference retain their prior behaviour. Main office and owner authorization retained. The separate manual Send exam SMS action remains deliberate. DMT timeline exposes historical exam/case details and evidence.
- Verified opt-out with scheduled exam preference set to disabled, marks, custom idempotency, revision evidence, cross-branch evidence denial and no outbox notices for unchecked updates in the isolated suite. Fake-gateway SMS tests explicitly opted in and verified expected notifications. Chrome at 390 px verified marks, custom record form, evidence controls and default unchecked SMS setting. No live DMT records or real SMS were submitted for verification.

### 2026-12-19 — Text.lk positive balance and conflicting expiry

- Request: correct the expired-balance warning after top-up. The live read-only Text.lk balance endpoint returned HTTP 200 with 1,259 remaining units and a past expiry date of 1 December 2026. This contradictory provider data previously produced a definitive expired-credit warning. Changed diagnostics to distinguish positive credit with a past reported expiry from zero credit with expired date. The UI reports the inconsistency and the Refresh status button forces a fresh balance lookup. The low-credit threshold remains 100 and provider-declined sends retain their own error diagnostics.
- Verified the live authenticated diagnostics return 1,259 units and the expiry-conflict flag, and Chrome displayed the new message without the expired-credit assertion. Fake gateway tests passed. No test SMS was sent, so actual provider message acceptance after top-up remains unverified.

### 2026-12-19 — Independent scrollable and collapsible sidebar

- Request: desktop sidebar must scroll independently of page content and expand by default with a collapse control. Updated staff and student desktop shells and responsive CSS to use independently scrolling navigation within the fixed rail, collapse to an icon-only rail with accessible labels, and remember each audience's choice in browser storage. Mobile four-button navigation is retained.
- Verified Chrome at 1280×650 that navigation content exceeds the independent viewport, collapse persists across pages, expand restores the rail; student feedback and DMT forms rendered at 390 px without horizontal overflow. Applied migrations 039–042 locally; all nine combined training/feedback/DMT/expense/SMS tests passed against isolated schemas, and final lint/build/typecheck and whitespace checks passed. Restarted the local services and confirmed the new WegaGPS session, SMS diagnostics, and owner/student feedback routes. No production deployment performed.

### 2026-12-19 — Intermittent GPS service-unavailable warning

- Request: investigate the generic service-unavailable warning displayed on GPS tracking. The API was listening and an initial authenticated fleet response was connected with clear WegaGPS diagnostics, but intermittent local requests failed with `EADDRNOTAVAIL` or connection errors. macOS showed approximately 14,600 pending TCP connections from Infinity Mail to its mail server, occupying most of the available dynamic port range. The user closed Infinity Mail, after which local connections immediately succeeded and the pending connection count dropped to near zero. The exact original browser request was not captured before recovery.
- Authenticated verification after the user closed the app returned HTTP 200 for fleet, tracker directory, tracker health and geofences. The WegaGPS feed was connected, all diagnostics clear, seven trackers and seven vehicle locations available, and four geofences returned. The API key was not changed.
- Fixed the GPS UI so a transient geofence request has its own contextual warning and retries every 15 seconds until successful. Fleet refresh failures retain the existing eight-second retry and now give a specific recovery message. A successful request clears its warning. Added Sinhala and Tamil interface messages; updated README and architecture guidance.
- Final lint, build, TypeScript and whitespace checks passed. Restarted the local web service only. Chrome intercepted the first fleet and geofence requests with temporary HTTP 503 responses, verified both warnings appeared and independently cleared after recovery, then reloaded the real live map with connected status and no generic error. No vehicle, mapping, provider token or real operational record was changed. The unrelated mail application's connection retry behaviour is outside this repository.

### 2026-12-19 — Automatic session expiry redirect and login entry point

- Request: prevent a session-expired workspace from remaining on a broken interface and redirect the root mock-data dashboard at `/` to `/login`.
- Replaced the root page with a server-side login redirect. Added common browser handling for confirmed HTTP 401 responses on staff, office, student and attendance kiosk routes, including learning media and multipart upload requests. The handler replaces the expired workspace with the shared login page and displays a helpful reauthentication message in English, Sinhala and Tamil. Existing invalid credential errors stay on the login form. Staff attendance and student profile status checks refresh on focus and reconnection, and the kiosk now polls its session every ten seconds while visible. Staff off-shift access still opens the attendance lock; a network failure receives a localized connection message rather than being assumed to be expiry. Session duration, cookies and API authorization were unchanged.
- Verified HTTP 307 from `/` to `/login`. Chrome verified direct anonymous visits to staff GPS, office registration, student theory and kiosk each redirect automatically. Created isolated browser login sessions for an owner, demo student and attendance kiosk, expired only those session rows, and verified open workspaces redirected automatically to login. Also verified incorrect credentials stayed on login with an error, a valid off-shift staff session retained its attendance gate, and a simulated network failure kept its recovery screen. Final lint, build, type checks and whitespace checks passed. Restarted the local web service; API and existing user sessions were untouched. Temporary test session rows removed. No production deployment performed.

### 2026-12-19 — Owner-only vehicle editing and deletion

- Request: add a vehicle delete option available only to the administrator and restrict vehicle detail editing to the administrator. The existing owner role is the administrator. Added owner-only deletion to both branch and shared fleet lists, a confirmation dialog, feedback and localized controls. The API independently authorizes the owner and checks the route branch. Existing owner-only editing remains enforced.
- Migration 043 archives vehicle records, keeps historical foreign keys and makes normalized plates unique among active vehicles. Fleet repository removal locks the vehicle, rejects unresolved active handovers, active/upcoming lessons and outstanding maintenance, closes the active GPS assignment and records a single audit event. Active fleet, training, handover, GPS and dashboard queries exclude archived vehicles, and GPS import does not automatically recreate archived-only plates. Explicit re-registration is possible. Past lessons, fuel, maintenance, finance and GPS assignment history are preserved. Updated the fleet UI/CSS, GPS audit label, translations, migration, relevant API modules and repository documentation.
- Verified migration 043 applied locally; lint, production build, TypeScript and whitespace checks passed. Nine isolated GPS and training tests passed, including archive/retry, tracker unlink, no automatic recreation, explicit registration reuse and open-operation conflicts. Restarted local API and web. Chrome verified owner confirmation cancellation, assigned and shared fixture deletion, and removal from the active lists. No real vehicle was deleted. No production deployment performed.

### 2026-12-19 — Preserve authorized fleet viewing

- Follow-up: other users may retain the View option. Kept existing branch-scoped staff visibility and operational permissions for fuel and maintenance. Verified an eligible front-desk fixture could open vehicle detail in Chrome, with edit/delete controls absent; direct edit and delete API requests each returned HTTP 403 while the read returned HTTP 200. Temporary browser-test records were cleaned up. No further dependency.

### 2026-12-19 — aaPanel VPS deployment instructions

- Request: provide Linux VPS deployment instructions using aaPanel, PM2, `app.ruwansiri.com` and only the first administrator. Added `docs/DEPLOYMENT_AAPANEL.md` and linked it from README. The guide covers DNS, loopback Nginx routing, HTTPS, clean source transfer, Node 24, MySQL and Redis, production environment, migrations, first-owner initialization, single-instance PM2, startup persistence, checks, optional provider activation, address index and backup/update steps.
- Verified the commands and environment variables against the current workspace scripts, schema and configuration; inspected migrations for account seeding and confirmed only business catalogues are seeded. Checked current aaPanel proxy and PM2 startup documentation. Existing direct-socket login rate limits share the reverse proxy's source address; documented this limitation and the trusted-proxy follow-up for concurrent public use. No application code, credentials, database records or VPS infrastructure were changed. The user will execute deployment; remote DNS, certificate, process and login verification remain pending.

### 2026-12-19 — Ubuntu deployment clarification

- Request: the target VPS runs Ubuntu. Updated the aaPanel deployment guide to include Ubuntu package preparation, application-user NVM installation of Node 24, PM2 installation, version checks and systemd startup guidance. Retained the same public domain, fresh database and first-owner-only initialization. Checked the official NVM installation instructions and repository Node version. VPS release, SSH access and available resources remain unverified; no remote actions were performed.

### 2026-12-19 — Complete Ubuntu deployment guide

- Request: update the deployment guide for the Ubuntu VPS, retaining aaPanel, PM2, the `app.ruwansiri.com` domain and first-admin-only provisioning. Expanded the guide with separate administrator/application/Mac terminal contexts, package and resource checks, source upload verification, explicit environment editing, prompted owner email/password, a copyable PM2 configuration, systemd startup verification, ordered maintenance commands and troubleshooting.
- Follow-up: retry the interrupted guide update. Completed the documentation changes and cross-checked script names, port and origin configuration, Node 24 requirement, migration directory and account setup expectations. All 13 Bash command blocks passed syntax validation, and `git diff --check` passed. No application or VPS changes were made. Remote deployment and runtime verification remain pending.

### 2026-12-19 — VPS project directory and MySQL account

- Request: update the deployment guide with the actual aaPanel project directory `/www/wwwroot/ruwansiri` and MySQL database and username both `ruwansiri`. Updated source transfer, working directories, ownership command, environment connection URL, database checks, PM2 paths and maintenance commands. The guide instructs aaPanel to proxy all app requests and use a separate empty public document root if a static site is required, protecting the private project files. No password or other secret added. No VPS or database changes performed.

### 2026-12-19 — Simplified deployment from cloned repository

- Request: the Ubuntu VPS already has the repository cloned to `/www/wwwroot/ruwansiri` and npm dependencies installed. Provide straightforward next steps directly in chat, using the local backend environment as the baseline. Verified production origin validation, demo-login restriction, provider configuration, workspace scripts, API/web ports, and owner bootstrap command. Instructions retain the user's enabled SMS/WegaGPS and reminder settings with secret placeholders, use the actual VPS MySQL/Redis credentials and ports, configure the same-site frontend origin, initialize only the owner, start through PM2 and configure aaPanel proxy/SSL. No secrets recorded, no VPS changes performed. Actual Redis configuration, remote checkout revision and deployment remain for verification on the server.

### 2026-12-19 — VPS application port allocation

- Request: assign available application ports using the supplied VPS `ss` output. Confirmed frontend 3600 and API 4600 had no listener in the snapshot; existing database service uses 3306 and Redis uses 6379. Updated production deployment guide and commands for PM2, API environment, Nginx routing, local readiness and maintenance accordingly. Local development defaults stay intact. The listener identifies MariaDB rather than MySQL, so documented version and finance-migration collation compatibility checks before migration. No other services or ports altered, and remote port availability must be rechecked before starting.

### 2026-12-19 — Production port configuration and full deployment walkthrough

- Request: update the application code for the VPS port allocation and provide a full deployment guide directly in chat. Added root `ecosystem.config.cjs` to start both PM2 processes on private interfaces, with API 4600 and web 3600 and one instance of each. Added tracked production environment examples for both workspaces and changed the backend production fallback port to 4600 while preserving the existing development port 3001. Updated architecture, README, deployment guide, and Git ignore exceptions for placeholder-only examples. The guide uses the cloned project directory, existing database user and database, Redis 6379, HTTPS domain, first-owner-only bootstrap, and includes an optional separate MySQL 8.4 Docker deployment if the shared MariaDB is incompatible. No secrets or local environment files were changed.
- Verified PM2 config load and two loopback binding specifications, production/development/explicit API port resolution, full lint/build/typecheck and whitespace checks. PM2 process launch, the VPS database version and compatibility, external DNS and HTTPS remain unverified because the server is not connected in this session. Changes remain in the local workspace for transfer; no remote repository push or VPS changes performed.

### 2026-12-19 — Resolve MariaDB migration 022 and downstream compatibility

- Request: production migration halted after 021 on VPS. The user ran the failing SQL directly and reported MariaDB 10.11.10 error 1901 with `PAD_CHAR_TO_FULL_LENGTH` warning. Migration 022 now trims the fixed-length vehicle ID inside the generated expression; migration 029 likewise trims the active staff ID. Unique constraints remain in place, and already-applied MySQL schemas remain valid. A later MariaDB finance migration failed on the MySQL-only collation; the migration runner validates and uses the current database's utf8mb4 collation for migration 035. Migration failures now display the filename, database error code and bounded SQL error message rather than the generic operation failure. Completed migration rows are retained; no migration is manually marked applied.
- Provisioned a separate temporary MariaDB 10.11.19 instance on loopback with its own data directory. Reproduced the later finance collation failure, applied the fix, and successfully resumed through 043. Independently ran all 43 migrations on fresh MariaDB and local MySQL schemas; repeat invocation applied no additional migrations, initial owner creation yielded exactly one owner and zero students, and finance views queried successfully. Verified MariaDB active tracker and staff uniqueness, relinking and check-out/recheck-in, including padding SQL mode. Tested a deliberately failed migration in a disposable MySQL schema and confirmed filename/error diagnostic and unchanged migration history. Updated architecture and deployment instructions. Full API/runtime MariaDB parity and exact VPS version execution remain unverified; no VPS records changed. User must transfer the three changed API files, rebuild and rerun migration against the existing database.

### 2026-12-20 — Automatic SMS in registered learner medium

- Request: when a student is registered with Sinhala, English or Tamil medium, student SMS must use that medium. Implemented centralized Unicode SMS templates selected via `application.theoryMedium`, with English fallback for legacy missing-medium records. Covered welcome, student portal credentials, payment receipt and extra lessons, instalment plan and upcoming deadline, booking confirmation/reschedule/cancellation/reminder, lesson completion, DMT exam dates and reminders, results/marks, retest, DMT reference/permit/paperwork/licence and custom DMT update notices. The registered medium is read when an outbox message is created or direct SMS is sent; older already-prepared messages retain their text. Staff-entered titles retain their original wording. The owner SMS composer now filters registered recipients by medium, supplies corresponding template text, and validates the selected students' medium server-side. Free-form SMS is authored by the owner in the selected language; manual external numbers have no registration medium. Text.lk plain-text JSON supports Unicode per its official documentation. No live messages were sent.
- Verified with intercepted provider requests that Sinhala and Tamil characters survive the request payload; isolated database workflow tests cover all three media, welcome, login, payment, booking, reminders, DMT update/manual exam notices and composer language mismatch protection. Existing English SMS and outbox idempotency checks passed (8/8 combined tests). Full lint, production build, and TypeScript checks passed; final lint/type validation after minor interface changes also passed. Changed the official reminder's phone regex to portable `REGEXP` for MariaDB. No schema change or existing registration edits required.

### 2026-12-20 — Editable DMT identification numbers

- Request: add three distinct editable fields in the DMT record page for DSR Number, MT Number and Certificate Number; collect outside registration, allow entering or editing at any time. Added optional text fields to the existing revision JSON and DMT record editor, with translated labels and values in revision history. Preserve leading zeroes and alphanumeric references; apply a 64-character limit. Existing SM/MT reference stays available. Older clients omitting the new fields preserve the saved values; explicit blank clears a value. The existing main-office/owner branch authorization, revision protection, audit records and optional SMS notification remain in force. MariaDB JSON strings are normalized in DMT record and history reads. No database migration required.
- Verified add, edit, clear, omission by an older client, stale revision rejection and prior values in stored revision history using the same isolated database test. Final build and type checks passed. The changes are in the local repository. No VPS deployment or production records changed.

### 2026-12-20 — Learning material video uploads and inline YouTube playback

- Request: allow admin to upload a video for each learning material or add a YouTube video link so students can play inside the site. Added separate MP4/WebM video upload (existing 10 MB limit) and YouTube link fields for new/imported theory lessons, practical materials, dashboard-light guide and each mock exam question. Preserve previous image/attachment. Accept HTTPS YouTube watch, shortened, Shorts/live and embed links, canonicalize to one video ID, validate uploaded video MIME, allow video-only lessons with correct publication/vehicle-class rules. Student renderer plays uploaded media using the authenticated range endpoint and embeds the fixed privacy-enhanced YouTube player with inline mobile controls, without a forced redirect. Mock snapshots preserve the video reference. Normalized catalog/attempt JSON returned as strings on MariaDB and kept learner access gates. Existing content is preserved in JSON; no migration.
- Tested a real generated MP4 upload, correct persistence and delivery bytes, invalid/spoofed URLs, wrong attachment MIME, theory/practical visibility and mock attempt video snapshot, and post-pass theory access rejection in an isolated MySQL schema; tested catalog save and private video retrieval in MariaDB 10.11.19. YouTube embed validation follows the provider documentation; actual remote video playback and owner-controlled embedding availability were not tested. No production media or records changed.

### 2026-12-20 — Owner creation of attendance device accounts

- Request: admin needs to create attendance accounts through the system. Added Create attendance account under Staff attendance → Attendance phones, branch selection, attendance-prefixed username, password and confirmation. The owner-only, origin-verified endpoint validates an existing branch, enforces unique username and 15-character minimum, uses Argon2id and records the owner audit event transactionally. Existing shared login routes the account to the branch kiosk. Original terminal setup and revoke-session operations remain available. No migration required.
- Verified controller owner authorization and branch/device creation, wrong role and duplicate username denial, password hash verification, minimum password and successful kiosk login on isolated MySQL; MariaDB provision/login also passed. No actual attendance account or employee shift was modified.

### 2026-12-20 — Vehicles available to selected branches

- Request: allow owners to assign a vehicle to multiple selected branches (not only one or all), including creating a new vehicle through Link tracker. Added migration 044 with vehicle/branch foreign keys and a shared selector in Fleet registration, vehicle editing and tracker register-and-link. One branch continues using the home branch column; multiple branches use the explicit assignment table; complete shared vehicles with no restrictions continue to be available to all branches. Incomplete GPS imports cannot enter branch operations. Availability predicate covers branch fleet reads, maintenance/fuel access, handover eligibility, instructor assignment, booking availability and notebook completion, GPS maps/reports/trends, and dashboard fleet counts. Registration and edit writes are atomic and audited; changes blocked by active handover or incompatible active/upcoming booking. Legacy vehicle data preserved.
- Verified combined 19 tests across fleet GPS, training/handover, SMS, and learning catalog in isolated MySQL schemas. Added regression cases for two selected branches, exclusion of a third branch, tracker register-and-link, and unrestricted global shared vehicles. MariaDB 10.11.19 successfully applied migrations 001–044, registered and linked a multi-branch vehicle, excluded the third branch in fleet/GPS/handover/training assignment, and changed the branch assignment. The MariaDB run also verified DMT numbers add/edit, attendance account login, learning video bytes and all eight SMS tests. Applied migration 044 to the local database; no production VPS changes. Final production build, lint, and workspace TypeScript checks passed. The final 19-test MySQL run and eight-test MariaDB SMS run passed. During MariaDB testing the DMT revision value also required numeric normalization; fixed and verified add/edit. MariaDB catalog, training package, SMS instalment and GPS position JSON strings are normalized at their affected entry points. VPS update requires syncing code, rebuilding, applying migration 044 and restarting the two PM2 services.

### 2026-12-20 — Free multilingual learning-content translation investigation

- Request: recommend a permanently fee-free open-source translation approach for new learning materials authored in any one of Sinhala, Tamil or English, automatically producing the other two languages without overloading the small production VPS. Reviewed the owner-authored catalog and existing registered-medium access rules. The recommended candidate is Meta M2M100 418M (MIT; all three languages supported) running in the owner's browser through Transformers.js with quantized model weights, cached after initial download. This uses the owner's computer for inference and saves generated translations in the existing catalog as editable drafts. An on-demand CPU INT8 CTranslate2 worker is an alternative if measured VPS memory permits. Do not translate at learner read time or replace existing reviewed materials. Preserve rich-text structure, media references and original exam answer keys; review generated driving terminology before publication.
- Verified model language support and MIT license on the official model card, browser-compatible converted weights and CTranslate2 model support in the official documentation. Browser model download is substantial and runtime RAM/CPU and Sinhala/Tamil translation quality remain unbenchmarked. No translator installed, code or database changed, nor external translation service called. Implementation and a representative translation quality/resource test are pending a decision to proceed.

### 2026-12-20 — Translation production usage clarification

- Request: explain whether production browser translation requires a manual installation on the administrator's computer and whether server-side is possible. Explained browser model download/cache versus a one-time VPS setup, both without per-translation API charges. No code changed in this clarification.

### 2026-12-20 — Administrator device capacity concern

- Request: assess the effect of a slow administrator device. Confirmed browser inference can be slow or fail on low-resource devices and recommended an on-demand, bounded CPU INT8 server worker, a background queue and persistently saved translated content. No device benchmarks performed.

### 2026-12-20 — VPS resource screenshot

- Request context: supplied aaPanel screenshot for sizing the translation approach. Observed 8 CPU cores, 23.47 GB RAM with 4.46 GB used, and 386.4 GB storage with 32.9 GB used. Recommended a two-thread CPU worker running one job at a time. Actual peak production resources and inference speed remain unmeasured; no VPS access performed.

### 2026-12-20 — Implement offline server translation and setup instructions

- Request: implement the selected no-fee server-side M2M100 418M INT8 translation approach and provide a simple step-by-step Ubuntu/aaPanel/PM2 setup in chat. Added migration 045, owner-only translation controller/service and a persistent queue with a single database-scoped worker lock. New catalog creation can atomically queue the other two languages by default when configured. Existing originals can generate missing linked drafts, retry failures, and open the saved target drafts directly. Source revision is checked before and after inference; publication is always explicit. Existing reviewed translations and manually created records are preserved. Category links are reused when the target category exists, otherwise the translated lesson uses the default list until reviewed. Python translates text and safe HTML text nodes and retains vehicle classes, media/YouTube links, dashboard grouping and MCQ option order/correct index. The process uses two CPU threads, reduced scheduling priority, repeated-text caching and a 30-minute timeout, then exits to release memory. The owner interface uses the three locale catalogues for the new controls. No student portal layout changes.
- Added one-time Ubuntu setup script under `apps/api/translation` with a dedicated venv, pinned checkpoint and dependency versions, local INT8 conversion and Sinhala/Tamil Unicode smoke check. The model's old tokenizer does not expose all language tokens to current Transformers; explicitly register its 100 language tokens before conversion, preserving their IDs. Added optional private runtime paths to the environment examples, documented in README, architecture, scope and security. Model files and Python cache are excluded from the tracked application. No paid API or external translation service is used at runtime.
- Verified migration 045 against a disposable MySQL schema and applied it to the local test database. Three learning tests passed, covering original catalog coverage, source/target linkage, category mapping, owner-only status, retry, atomic rollback, correct revision and preservation of manually edited drafts (deterministic translator). Two Python structure tests passed for HTML/attachments, dashboards and exam answer indexes. Full workspace lint/build/typecheck passed; shell syntax and whitespace checks passed. Installed CTranslate2 4.9.4 and Transformers 4.57.6 in an isolated temporary directory. Using the original tokenizer and a small synthetic M2M100 checkpoint, reproduced and corrected the vocabulary mismatch, converted to INT8, loaded on CPU and verified target prefixes for all three languages. The actual 1.94 GB checkpoint download was stopped after repeated transfer timeouts; real translation quality and runtime memory/time on the user's VPS remain unverified. The setup script includes the real model download and required smoke check. No production VPS changes or repository push performed.

### 2026-12-20 — Organize learning topics by language versions

- Request: group each topic's existing English, Sinhala and Tamil materials together because the former flat list made them hard to identify; account for the previous uncommitted translation implementation. Added migration 046 to link the 18 original theory topics and five mock papers by verified legacy number and content kind, restricting automatic associations to imported IDs. Added owner library topic cards with three language slots, per-version status/edit/delete, search across all translated titles, missing-language generation and explicit linking of standalone versions. Preserved the previous translation feature and independent published content. Deleting a topic anchor promotes a remaining variant so surviving translations remain together. Link actions validate owner, revision, kind, medium, existing associations and queued jobs, with audit history. Translation category lookup now resolves equivalent categories from any language member.
- Verified the migration leaves all catalog rows unchanged in a disposable MySQL schema and produces 46 links, 23 three-language topics and the single imported English dashboard guide. Verified distinct same-title Warning signs groups, same-number mock paper separation, manually linked versions, missing-only generation, retry, and anchor deletion. Applied migration 046 locally, where the 46 imported links were confirmed. Production migration and actual translation model quality remain unverified. No commit or push performed.

### 2026-12-20 — Align learning categories and add student preview

- Follow-up request: match the learner portal's Lessons, Driving tips, Road signs, Mock exams and custom topic categories in the admin library; permit the owner to preview how existing, new or edited content appears to students. Added category tabs, filtering, counts and explicit student category selection in the editor. Reuse the learner's existing lesson header/card, mock question, practical material and dashboard rendering in a preview with selectable desktop/narrow display. Included unsaved text, HTML, road-sign images, uploaded media, embedded YouTube video and interactive mock question navigation without creating student activity. Added owner-only preview endpoints with the same HTML sanitizer, canonical YouTube URL checks and private media range sender as the existing learner flow. Preserved learner styling and access rules.
- Verified workspace lint/build/typecheck, database and Python-independent catalog checks, preview HTML sanitization and role denial. Local migration 046 applied. Browser verification follows below. No model installation or production changes performed.
- Browser verification using a separate local API/web pair (SMS and GPS disabled) confirmed the 24 topic cards, full three-language rows, Lessons/Driving tips/Road signs/Mock exams tabs, Tamil-title search returning both distinct matching topics, learner-style existing lesson and mock previews (option selection and next question), unsaved rich-text preview and no horizontal page overflow at 390 px. No test content was saved from the preview. Removed the redundant category dropdown in the library following the tab verification; retained the labeled category selector in the editor. Final build/typecheck and lint were rerun. The previously implemented M2M100 runtime is still uncommitted and its real-model smoke test remains pending installation on the VPS.

### 2026-12-20 — Production still serving the earlier learning library

- Request: investigate why the production learning materials screenshot still shows the old flat list after the recent update. Verified that the local checkout and remote main are at commit `f64cfb9`, containing migrations 045–046 and the topic grouping, category tabs and student preview. Public production requests to `/staff/learning` repeatedly returned the old prerendered JavaScript bundle. Requests to `/staff/learning?version=f64cfb9` repeatedly returned the new bundle containing the topic cards, category tabs, preview and translation references. Cloudflare reports HTML as DYNAMIC, while the response contains Next.js prerender/cache headers and a shared-cache lifetime of 31536000 seconds. The new translation API endpoint responds with the expected unauthenticated HTTP 401. The observed difference is consistent with a stale URL-specific cached response; the exact upstream caching layer and authenticated migration status are unverified. The VPS SSH host key is not trusted locally, so no remote changes were made. Provided the verified cache-busting URL for immediate access. Changed the learning page to dynamic rendering to prevent year-long shared caching on future deployments; production cache cleanup and deployment remain pending.
- Verified the web production build now marks `/staff/learning` as dynamic and a temporary local production server returned `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`. Updated the aaPanel deployment guide to disable frontend proxy caching and distinguish HTML from hashed immutable assets. The cache-prevention code is local and uncommitted. The deployed cache-busting URL was verified to serve the updated assets; an authenticated owner view was not accessed.

### 2026-12-20 — Deployment and cache cleanup commands

- Request: provide clear commands to deploy the learning-page cache fix and clear the server cache on the existing Ubuntu aaPanel VPS. Verified the local and remote main revisions are both `cbe6832`, containing the dynamic rendering fix and proxy configuration guide. The live plain URL still responds with prerender/cache HIT headers and a one-year shared-cache lifetime. Prepared commands to pull the updated checkout, stop the named PM2 services, remove only the generated Next.js build/cache directory, rebuild both workspaces, apply any pending migrations, restart and verify. Included inspection of aaPanel's actual frontend proxy configuration, disabling its HTML proxy cache, validating and reloading Nginx, and checking the local origin and public response headers. No remote action performed; the user will run the commands in the VPS terminal. Cloudflare reported DYNAMIC for the live HTML, so the exact stale upstream cache location remains unverified.

### 2026-12-20 — Review supplied aaPanel Nginx proxy configuration

- Request: explain exactly how to update the pasted production virtual-host configuration to disable the stale frontend cache. The supplied file declares a domain-specific `proxy_cache_path` but does not explicitly enable `proxy_cache` in any of its three shown proxy locations; an inherited or included setting is possible. Advise adding `proxy_cache off;` immediately after `proxy_pass` in the frontend, API and Socket.IO locations, retaining the existing routes, SSL settings and cache-zone declaration so references in aaPanel includes remain valid. Validate and reload Nginx before cleaning only the domain-specific generated proxy cache files. Verify the HTML Cache-Control header at both the local Next.js origin and public URL. No live configuration or remote cache files changed; the exact cache layer remains unverified until the user runs the checks.

### 2026-12-20 — Complete Nginx configuration for copying

- Request: provide the entire updated supplied aaPanel configuration in chat. Generated the complete virtual-host configuration from the pasted file by inserting exactly three `proxy_cache off;` directives after the existing frontend, API and Socket.IO proxy passes. Verified the three insertions and retained the certificate paths, includes, domain, ports, cache-zone declaration, timeouts, routing and other directives. The user will paste the replacement and validate/reload Nginx; live syntax and production cache state have not been verified from this session.

### 2026-12-20 — aaPanel custom server configuration context

- Request: resolve the validation error when the main configuration is read-only and the full virtual-host configuration is pasted into aaPanel's customized `server` block. The screenshot reports `proxy_cache_path` is not allowed at that location. Verified Nginx's official proxy documentation: `proxy_cache_path` is valid at HTTP scope, while `proxy_cache off` is valid at server scope and disables inherited caching. In the selected custom server block, remove the pasted complete virtual host and add only the cache-off directive, preserving any unrelated custom directives. The previously supplied main configuration applies only to the full file. Verify/save, test and reload Nginx, then clear the domain-specific cache and check response headers. No VPS settings modified from this session.

### 2026-12-20 — Staff password plus SMS/email OTP
- Request: secure owner/admin, front desk, main office and all instructor staff sign-ins with a password and an OTP delivered to both registered contacts, using the existing Text.lk gateway and supplied domain mailbox. Student and attendance device authentication remain separate.
- Added migration 047, Redis OTP issuance and atomic redemption, credential-snapshot checks, staff login/verify/password-status endpoints, TLS SMTP transport and dual-channel OTP delivery. Password verification issues only a challenge, successful OTP verification issues the secure staff cookie. Five-minute lifetime, five incorrect guesses, one-minute sending cooldown and three issuances per ten minutes. Both provider acceptances are required. Old staff sessions are revoked by migration.
- Verified real local Redis challenge issue/redeem/attempt/replay tests, real migrated disposable MySQL repository, and Nest HTTP controller session issuance and logout with delivery intercepted. SMTP authentication verification from the development machine timed out on ports 465 and 587; actual provider receipt and VPS connectivity are pending. No test messages sent to real recipients; mailbox password is in ignored local environment only.

### 2026-12-20 — Staff mobile contact
- Request: collect a phone number for staff accounts. Staff creation now requires a normalized Sri Lankan mobile number; Users editing supports mobile and existing missing numbers. Contact changes revoke staff sessions and retain owner audit history. CLI owner bootstrap can fill an existing owner's missing mobile once, and a fresh owner setup takes mobile as an argument.
- Verified typechecking, local disposable MySQL owner bootstrap, credential snapshot enforcement and staff creation. Existing production owners must have a mobile before the OTP release; other missing staff numbers can be corrected from Users. No production change applied.

### 2026-12-20 — Staff account invitation and first-login setup
- Request: send new staff credentials through SMS and email, including portal URL, email, phone and temporary password. First sign-in requires OTP, password replacement and return to login; next sign-in uses new password and fresh OTP, followed by mandatory Digital ID camera capture and staff attendance check-in (owner exempt).
- Created credentials delivery service, account creation and pending-password replacement actions, delivery outcome display, first-password API and login screen. Temp password flag defaults false for existing accounts; a newly created staff account starts pending. Password replacement enforces 15–128 characters, different from the temporary value, and revokes sessions. Staff portrait gate precedes attendance and backend workspace access checks the saved portrait. Updated contact approval session revocation. Owner can resend pending temporary credentials from Users.
- Verified isolated Redis and MySQL tests, HTTP no-cookie-before-OTP, protected access denial without portrait, capture then owner access, logout, and password replacement. Live provider and staff clock-in scenario with real phones remain pending; existing live test helpers now support OTP through disposable test accounts.

### 2026-12-20 — Send student login notices by email as well as SMS
- Request: add email delivery to existing student login credential SMS. Registration medium controls both notices. Preserve existing student provisioning and first-login rules.
- Student account creation/replacement reads the registration email and medium under the existing transactional learner lock, then delivers via the independent SMS and SMTP providers. The payment panel reports separate results and identifies a missing recipient email. Existing registration/account identifiers and password enforcement stay intact.
- Verified mocked dual-channel delivery with Tamil SMS and HTML; student templates tested for Sinhala, Tamil and English, escaped variables and required details. Real student inbox delivery remains dependent on production SMTP connectivity.

### 2026-12-20 — Professional localized login email templates
- Request: a polished marketing-style template with explicit next steps; each learner receives their registered medium and staff receive all three languages.
- Added table-based mobile-friendly HTML, purple school branding, clear credential card and portal button, embedded school car artwork derived from existing learner asset, plaintext companion, trilingual staff OTP email and localized per-medium student invitations. Dynamic values are escaped and the image is embedded using CID. SMTP sender uses the supplied domain mailbox.
- Verified all language variants, local fake channel dispatch, credentials and markup escaping. Rendered a fictional English student notice in headless Chrome and inspected layout. No actual provider send or deployment.

### 2026-12-20 — Complete onboarding email content and attribution
- Request: include login URL, username/email, phone, temporary password, sign-in instructions, new password requirements, portal usage, future sign-in, Digital ID photo requirements, Ruwansiri school website, professional illustrations, copyright reserved to Ruwansiri Driving School and design/build credit linking Infinity AI (Pvt) Ltd to its supplied website in every email.
- Completed the student/staff language-specific content, password and photo guidance, role-specific workflow and future-login instructions, clear credential card and common HTML/plaintext footer with both supplied website links. Staff email includes all three languages, student email uses only the applicable medium. Added documentation to README, ARCHITECTURE, SCOPE, SECURITY and aaPanel deployment guide, plus environment examples without secrets. Added provider-independent tests and adapted existing live HTTP access suites for OTP.
- Verification: Node 24 full npm check passed (lint, API/web build and typechecking); four OTP/email tests passed including real local Redis, disposable MySQL migration/repository, and actual Nest HTTP endpoints with intercepted delivery. Existing practical-training migration/integration suite passed 2 tests. English fictional email inspected visually. SMTP verify from local machine timed out on both 465 and 587; no actual email or SMS sent. Credentialed live HTTP suites and inbox/mobile delivery require a configured disposable account on the VPS. Migration 047 was made retry-safe for a partially added column and the isolated database/HTTP suite passed again. Production migration, owner contact bootstrap, both channel checks and PM2 restart remain deployment dependencies; no production deployment performed.

### 2026-12-20 — Simple chat deployment instructions for staff OTP and emails
- Request: give simple step-by-step instructions in chat for deploying the latest changes to the existing Ubuntu aaPanel/PM2 installation at /www/wwwroot/ruwansiri. Checked the existing development working tree (changes remain uncommitted), production environment examples, migration 047, owner mobile bootstrap command, PM2 process names and ports, and SMTP transport configuration. Instructions cover pushing the update, database backup, private SMTP environment configuration, SMTP authentication verification before migration, build/migration, missing owner phone bootstrap, restart, and staff login/delivery checks. A failed SMTP check must be resolved before enabling mandatory OTP. No VPS changes, commits, pushes, or real messages performed in this turn.

### 2026-12-20 — SMTP authentication connection timeout during VPS update
- User reported `Connection timeout` from the deployment's Nodemailer SMTP verification command. Local DNS checks found mail.ruwansiri.com resolving to Cloudflare IPv4/IPv6 proxy addresses rather than the actual mail server; the MX-derived origin resolves to 46.250.232.70. Direct TCP checks to that origin succeeded on ports 465 and 587. Cloudflare's official mail troubleshooting documentation confirms mail hostnames must use DNS-only unless Spectrum is configured. Instructed the user to set the mail hostname's proxy status to DNS only, verify DNS resolution and repeat SMTP authentication before migrating/restarting the OTP release. No DNS or VPS changes made here, no email sent. Actual SMTP authentication remains pending after DNS correction.

### 2026-12-20 — Mail DNS corrected; SMTP TLS certificate rejected
- User initially reported stale Cloudflare IPs after setting mail DNS-only, then confirmed the VPS resolves the mail hostname to the correct origin. Authoritative Cloudflare nameservers, Cloudflare and Google public recursive resolvers independently returned the VPS address with TTL 300; no authoritative AAAA record remained. Local SMTP verification now reaches the server but fails TLS trust. Live certificate inspection on both implicit TLS 465 and STARTTLS 587 returned a Cloudflare Origin CA certificate, rather than a publicly trusted mail-server chain. Guided user to obtain a trusted Let's Encrypt certificate covering mail.ruwansiri.com and deploy its full chain and matching private key via aaPanel Mail Domain SSL, then rerun SMTP verification. Kept application certificate validation enabled. No certificate, DNS, application or VPS changes made here; SMTP authentication and deployment remain pending after server certificate replacement.

### 2026-12-20 — Clarify Cloudflare Origin certificate for SMTP
- User asked whether creating another Cloudflare Origin certificate would resolve the SMTP TLS failure. Explained that the observed Origin CA chain is the cause of the trust failure and a publicly trusted Let's Encrypt mail certificate is needed. No changes applied.

### 2026-12-20 — Mail certificate HTTP-01 validation returns 404
- User reported Let's Encrypt ACME authorization failure on mail.ruwansiri.com because the challenge URL returned HTTP 404 at the VPS. DNS is already correct and the HTTP validation token is not being served at the expected URL. Recommended DNS-01 validation in aaPanel, adding the generated TXT challenge value at _acme-challenge.mail in Cloudflare, checking public resolver results before verification, applying the full trusted certificate chain to the mail server, and retrying SMTP. Official Let's Encrypt challenge and aaPanel DNS verification guidance consulted. Manual DNS challenge renewal requires a new TXT value; automated renewal can use Cloudflare DNS API. No DNS, certificate or VPS changes performed. Certificate issuance and SMTP authentication remain pending.

### 2026-12-20 — BillionMail v4.9 certificate interface and DNS challenge workaround
- User screenshot identifies aaPanel's integrated BillionMail v4.9.0 Domain DNS Records dialog, which displays mail A/MX/SPF/DKIM/DMARC/PTR records, not an ACME challenge. Verified upstream v4.9 frontend source: clickable SSL days/status opens the Other Certificate tab with private key, certificate, Save and Apply Free Certificate; the integrated certificate request relies on HTTP port 80. Recommended obtaining a Let's Encrypt certificate independently with Certbot's manual DNS challenge on Ubuntu, adding the displayed TXT record in Cloudflare, then pasting matching private key and full certificate chain into the existing BillionMail SSL dialog. Manual DNS issuance requires repeating validation and installing the renewed certificate at renewal. No VPS, DNS, email or certificate changes performed; SMTP remains pending.

### 2026-12-20 — BillionMail TLS internal error after certificate install
- User reported TLS alert 80 from SMTP verification after the attempted certificate replacement. Live probes reproduced handshake failure with SNI on both ports 465 and 587, with no peer certificate; connecting to the origin without SNI returned the default BillionMail certificate, isolating the issue to SNI certificate selection. Inspected upstream v4.9 certificate save implementation: it regenerates the Postfix vmail_ssl.map using plain postmap, whereas its container startup script uses postmap -F hash:/etc/postfix/conf/vmail_ssl.map. Postfix official TLS documentation confirms -F is required for certificate/key file inputs. Provided targeted container map rebuild and Postfix reload commands, with SMTP retest; actual VPS map contents and outcome remain unverified. No server or source changed here.

### 2026-12-20 — SMTP handshake still fails after Postfix map rebuild
- User confirmed Certbot issued a multi-certificate fullchain and reported the same TLS alert 80 after attempting the suggested Postfix mapping regeneration/reload. Rechecked live SMTP: SNI handshake fails with no peer certificate while non-SNI returns the default certificate. Upstream BillionMail v4.9 rsyslog configuration confirms /var/log/mail/mail.log and the startup script confirms the -F map rebuild command. Requested focused Postfix TLS diagnostics, including actual SNI map parameter/entry and SMTP log, before recommending another server change. No secrets requested and no server changes performed. Actual error inside the Postfix container remains pending.

### 2026-12-20 — Postfix SNI log identifies key ordering error
- User supplied Postfix diagnostics confirming `tls_server_sni_maps = hash:/etc/postfix/conf/vmail_ssl.map` and explicit `error loading chain from SNI data for mail.ruwansiri.com: key not first`. This establishes that the previous map rebuild alone did not fix the PEM data ordering. Provided a targeted, key-pair-checked procedure to create a combined private-key-first PEM directly from the original Certbot files in the persistent Postfix SSL volume, back up the existing map, replace only the mail.ruwansiri.com SNI entry, regenerate with `postmap -F`, reload Postfix, and retest SMTP. Commands avoid displaying secret key contents. No server changes performed by the agent; VPS execution and verification pending.

### 2026-12-20 — Production deployed; staff invitation SMS reportedly missing
- User confirmed deployment successful and staff invitation email received, but reported the corresponding SMS had not reached the phone. Reviewed production-bound credentials-delivery, mobile normalization, Text.lk gateway, staff create and pending-password resend endpoints, UI delivery result and gateway diagnostics. Provider's official API docs confirm the send/report endpoints. Used the configured local Text.lk credential for a read-only SMS report query, filtering to staff invitation records and printing only delivery status/timestamp, sender and masked recipient suffix, omitting temporary passwords, message bodies and tokens. Two latest staff invitation records were marked Delivered by Text.lk, using the approved sender and two SMS units each. This demonstrates provider submission/reporting succeeded for those records; actual handset receipt and matching the user's intended recipients remain pending. No duplicate SMS sent and no application code modified based on unconfirmed device or carrier failure. Asked user to match masked phone suffix and inspect handset spam/blocked messages or provider report if missing.

- Follow-up to staff invitation SMS investigation: user confirmed the registration response was `accepted` and that the SMS had in fact been sent. No fix required; email and SMS delivery confirmed by user.

### 2026-12-20 — Investigate NA-8252 ignition and fleet-wide WegaGPS data quality
- Request: deeply investigate NA-8252 (device 316) displaying incorrect values and audit every other tracker's API data. User clarified that ignition always shows on. Reviewed the current GPS decoder, report aggregation and persistence, previous NA-8252 investigation, live provider documentation, and public H02 protocol/decoder source. Queried authenticated read-only WegaGPS devices, latest positions, each explicitly referenced last fix, and route/summary/trips/stops/events for all seven devices over 13–20 December UTC (seven-day historical interval) and current Sri Lanka day through the check. Also compared the preceding seven-day interval and raw H02 status flags. No tracker commands, data writes, private coordinates or provider secrets logged.
- NA-8252 was offline, last device contact 13 December 13:12:58 Sri Lanka time and last fix 13:10:48, with API ignition=true and last speed 5.56 km/h. Across 6–13 December's seven-day interval, all 4,905 route records reported ignition=true, including 3,054 stationary and 756 invalid fixes. The status values were 0xFFFFFFFF (4,670) and 0xFBFFFFFF (235); both keep H02 ACC bit 10 set. No ignition-off event was reported. The provider's engine-hours counter increased by exactly 112.844 hours, the elapsed time between first and last reported fixes including a 35.69-hour gap. The same protocol LY-0018 reports both bit states (0xFFFFFFFF/0xFFFFFBFF, with alarm variants): 1,075 false and 13,859 true fixes in the later week. This is upstream device/ACC reporting or provider decoder/configuration, not a boolean conversion or tracker association defect; physical wiring/firmware cannot be confirmed remotely. Recommended ACC input voltage/wiring and provider device protocol configuration checks while engine is actually switched off/on; no synthetic ignition states.
- All seven device IDs matched provider position references. The app parser accepted exactly every valid nonzero-coordinate fix across the later week; 67 invalid LY-0018 and 19 invalid NA-8252 fixes were correctly excluded. 58-7149 provider weekly average 84.87 km/h exceeds its maximum 70; current-day summary gives zero average and engine time despite 43.95 km, 10 trips. 253-4908 and 58-7149 each reported one negative-distance trip (-0.49/-0.46 km). LY-0018 had 11 adjacent-fix geometric speed spikes above 120 km/h, including 134 m in one second (481 km/h, tracker-reported 15 km/h); 58-7149 had one 159 km/h derived spike. Delayed/fix-time duplicates were common on GT06 trackers; replaying arrival-order monotonic accepted fixes produced no counter resets and matched provider distance for the three active trackers (378.78, 481.13, 480.81 km). GI-1572, NA-2588 and PA-1922 had no records in audited periods and old provider last-contact dates. No wrong-device report rows or HTTP failures in the two main audited periods. The local development database assignments matched all seven provider IDs and last counter values; production SQL/mileage was not directly inspected. Raw speed unit was verified from provider docs; API converts knots to km/h correctly.
- Application audit found provider aggregate average/max inconsistencies can pass through summary render because existing guard covers negative trip distance/average only. Existing map labels stale location; a stale recorded ignition is not a current engine-state observation. Scope was investigation of cause and all tracker feeds, so no GPS transform, historical counter, or production changes made. Next dependency: inspect/repair NA-8252 ACC signal at device and WegaGPS configuration, then verify a fresh false/true transition. Provider summary anomalies need separate validation/presentation correction and provider review. No live device commands or support tickets sent.


### 2026-12-20 — Compare WegaGPS UI and API ignition and correct live status presentation
- Request: investigate the user's correction that NA-8252 appears correct in the WegaGPS app, suggesting an API issue. Requeried the same raw position using bearer latest, bearer by-device, explicit position ID, and token-created browser-style cookie session. All returned position 11440251631, ignition=true, motion=true, H02 status 4294967295 and speed 3 knots; device endpoint reported offline. Computed attributes endpoint returned no account-visible definitions. Public WegaGPS web bundle directly uses the position ignition attribute for its ignition icon; no independent native application ACC evidence was available.
- User supplied native app screenshots. Map screenshot displayed the exact 13 December 13:10:48 Sri Lanka fix time, 5.56 km/h and 38,442.79 km tracker total distance, consistent with API values. Combined report screenshot showed seven Device stopped events on 12 December. Requeried the entire local day and matched all seven timestamps exactly. The events were deviceStopped, not ignitionOff; no ignition transitions were returned for the day. This establishes that the screenshots and raw API agree on the displayed inputs; the actual physical ACC state is not verified.
- Identified a presentation flaw in our live map: stale last reported ACC=true kept an engine-on green marker, despite an offline device. Updated GPS API fleet and unlinked tracker responses with currentIgnition, derived from online state and recent device observation (valid device timestamp, otherwise fix timestamp). The GPS fix/stale state remains distinct from sensor freshness. Updated stream's latest in-memory reading when a newer sensor packet reuses the same GPS fix, and when appropriate use that reading for the displayed last position without changing distance counters or persisted historical data. Live map/dash counts now use currentIgnition, exclude offline trackers from moving filters, and display current vs last reported ignition plus recorded speed in the details. Added Sinhala/Tamil labels. Preserved provider raw ignition and avoided inventing engine-off values for offline vehicles.
- Verification: all seven GPS tests passed, including offline/fresh/stale and newer parked-packet regressions in a disposable MySQL schema. Live provider probe across seven trackers returned NA-8252 last reported=true, current=null, with stale fix; actual provider packet timestamps used. No writes to live provider, no command to vehicle, no production deploy or database migration. Continued dependency: if WegaGPS native app shows an explicit ignition OFF field with the same position ID (rather than a movement stop), obtain that details screenshot and provider clarification. The other report anomalies from the prior investigation remain independent of this ignition presentation change.
- Final verification: full Node 24 `npm run check` passed (lint, production API/web build, type checks) and the seven GPS tests passed again after guarding invalid/future fixes and exposing packet timestamps for unlinked trackers. The public-provider event comparison and user screenshots agreed on all shown stop-event times. No production update applied.

### 2026-12-21 — Individual driving periods for practical training
- Request: replace dependence on student ID scanning for practical training with smartphone instructor controls and a paper notebook fallback entered by front desk, including multiple turns per student/topic, precise student-only GPS routes, distance, speed and comments in the student portal. No additional hardware or card replacement required.
- Added migration 048 and authenticated driving-period start/stop/finish operations on existing bookings. Server timestamps, curriculum validation, vehicle/instructor/learner locks, active-vehicle uniqueness, idempotent period IDs, and recorded actor/audit provenance preserve individual driving time separately from attendance and booking credits. The instructor stops the active student before vehicle transfers; the next student can then start. Existing QR attendance records can be finished.
- Updated Front Desk notebook to capture separate attendance and repeated topic-specific driving intervals per learner, with validation of boundaries and overlaps in a transactional submission. Updated Instructor Training and Student My Lessons with individual duration, feedback, topic and period route details; GPS reports fetch only the corresponding historical tracker windows and use strictly bounded fixes, separately sampled routes and observed speed/distance estimates. Historical attendance-only records are retained, but student-specific route attribution is unavailable without explicit driving periods.
- Verification: full Node 24 lint/build/typecheck passed and both training/GPS suites passed (9 tests) in disposable local MySQL schemas. Extended fixtures for live start/stop/repeated periods, notebook overlap and retry, per-period route isolation, historic attendance-only reports and authorization. Final Node 24 lint, API/web production build and typecheck passed; all nine tests passed again with interleaved live drivers in the same group, overlapping attendance with exclusive notebook driving periods, topic aggregates, half-open GPS boundary rejection, and isolated learner histories. A mobile-width Chrome smoke check against the built portal using synthetic API fixtures verified instructor start/stop and current-driver blocking, front-desk repeated-period controls, and the student topic duration/comments without horizontal overflow. Physical vehicle and live WegaGPS verification remain pending.
- Remaining dependencies: apply migration 048 before deployment, verify live GPS sampling and device availability against real supervised training, and train staff to stop periods before changing drivers. No live deployment or provider writes performed.

### 2026-12-21 — Deployment commands for individual driving periods
- Request: provide copy-paste VPS deployment commands in chat for the latest practical-training update. Verified the local main commit e699424 and origin/main match, with migration 048 present. Confirmed the existing aaPanel project path, the Node 24 build/migration steps, PM2 process names and readiness endpoint. Provided a database backup, fast-forward source update, build, migration, controlled restart and verification sequence. No production commands, migration, deployment or push performed; the VPS update remains for the user to execute.

### 2026-12-21 — Diagnose VPS migration failure
- User reported the production migration command ending with the generic “Database or setup operation failed” message. Inspected the current migration runner and migration 048; migration-file SQL exceptions receive filename/error details, while coded errors outside that block (including connection and migration-history operations) are masked by the outer handler. The npm global configuration warning is incidental. Provided a read-only diagnostic using the same API environment and mysql2 connection, checking database connectivity, server version, migration history and migration-lock availability without exposing credentials. No production changes performed; the actual database error remains pending the diagnostic output.
- Follow-up: VPS diagnostic connected successfully to MariaDB 10.11.10 and recorded migrations through 047. Reviewed migration 048 against already-corrected MariaDB migrations 022 and 029; the new indexed generated CHAR vehicle column lacked their explicit RTRIM padding normalization. Updated migration 048 to use the identical padding-safe expression; all nine local training/GPS tests passed again, including applying migration 048 to disposable MySQL databases. Provided the one-line VPS patch and standard migration retry. Remote MariaDB migration result and the original masked error remain unverified; no production action or push performed by the agent.

### 2026-12-21 — Animated portal preloader and loading-state transitions
- Request: prevent unrelated/intermediate screens flashing while the site loads, with a polished animated preloader. Reviewed initial role, profile-photo, attendance, student profile, layout and navigation states. Added a shared branded full-viewport loader with existing school car artwork, animated road, orbital motion and indeterminate progress; reduced-motion preference is supported. Root Next.js loading boundary and initial staff workspace, learner, attendance and photo gates use the loader while their actual checks are pending. Protected shells avoid rendering a default staff menu without an authenticated account; errors and real photo/attendance setup requirements remain reachable. Sign-in/out transitions and the learner post-pass redirect use the same loader. Localized loader copy.
- Verified production web and API builds, lint and typechecking; delayed mock API requests in an isolated headless Chrome session on the real tracking route showed the branded loader with no staff sidebar before access resolution. Inspected the screenshot visually. No artificial timed loading delay, no production deployment. Existing unrelated migration 048 changes preserved.

### 2026-12-21 — Staff OTP resend
- Request: add a way to request another OTP directly from the verification screen. Added origin-checked /staff/login/resend accepting only the active challenge, rechecking the current account credential snapshot and applying existing issuance cooldown/rate limits plus an independent resend IP/challenge limit. The password-verified challenge can be used to resend for at most 15 minutes, individual codes expire within five minutes, and successful dual-channel delivery atomically invalidates the earlier challenge. Failed dual-channel resend preserves the prior unexpired code. Login UI shows resend cooldown, code expiry, localized feedback, and clears the prior entered code when a new challenge is accepted. Password is not retained for resend; no session issued until code verification.
- Verified four OTP/email tests against local Redis and disposable MySQL/Nest HTTP with intercepted delivery, including cooldown, expired code resend, old challenge rejection, new verification and failure preservation. Mock browser login confirmed disabled resend countdown, actual resend endpoint submission and cleared code input. Full lint/build/typecheck passed. No emails or SMS sent during verification, no production deployment or migration required for this feature.

### 2026-12-21 — Interactive GPS route replay controls
- Request: add automatic start-to-end route playback, 1x, 1.5x, 2x, 2.5x and 3x speeds, and rewind controls to the existing report route slider shown in the supplied screenshot. Added play/pause, reverse playback, start/end, forward seek and manual slider; playback follows existing recorded sample points with relative speed and a practical accelerated normal pace for long routes. Seeking or locating a stop/event pauses replay, report changes reset playback, and the selected sample updates the existing map marker/time/speed. Added responsive controls and translated labels. No changes to provider report data or GPS storage.
- Verified real tracking route UI with intercepted fixture reports: start/end seeking, reverse and forward progression, pause retention, all five speed options, and controls fitting 390px mobile width. First immediate start-seek read captured the pre-React update; repeated with a short DOM update wait and passed. Headless test did not render map tiles, so actual map visual was not independently verified; existing replay-marker component receives the advancing recorded point. Full lint/build/typecheck passed. Isolated test browser and Next process stopped; no production deployment.

### 2026-12-21 — Staff workspace access independent of attendance
- Request: remove mandatory staff check-in as a condition for front desk, main office and instructors to use the system. Both staff and office layouts now use the staff digital ID photo gate directly, without the attendance lock screen or status polling. Staff API identity still requires a valid OTP-verified session, completed temporary password replacement, digital ID portrait and existing role/branch authorization. Attendance status and branch kiosk punch recording remain available; payroll and attendance history retain existing behavior. Staff credential email guidance in all three languages now describes attendance recording independently of workspace access. Updated README, architecture, scope and security guidance. No schema change required.
- Verified full lint, API/web production builds and typechecking, plus all four staff OTP/email tests. Extended the disposable MySQL/Redis Nest HTTP test to verify all three staff roles can sign in, are denied workspace access until photo setup, then receive their role and assigned branch with no open shift, cannot administer accounts, and report attendance working=false. Updated the external instructor/kiosk integration test to expect authorized access before check-in and after check-out; that credentialed integration test was not run, and live kiosk/browser behavior and production deployment were not verified. Existing unrelated changes preserved.

### 2026-12-21 — Attendance access update deployment instructions
- Request: provide server commands to deploy the latest attendance access change. Verified that the updated source is on remote main at 82f3d10 and checked the existing aaPanel/PM2 maintenance guide, process names and API readiness endpoint. Provided the fast-forward pull, install, build, pending-migration, restart and readiness commands, along with optional site-specific Nginx cache clearing. No server commands executed from this session. Production deployment and staff login verification remain with the operator.

### 2026-12-21 — Investigate new staff temporary-password sign-in
- Request: investigate a newly created production staff account rejecting its temporary password at first sign-in. User confirmed the email address was used and the error was “Email or password is incorrect”. Traced the admin create form, API schema, hash persistence, credential delivery, email rendering and password/OTP verification. The create path passes the exact submitted password to both hashing and delivery; local real HTTP testing did not reproduce a rejected correctly entered password. Identified that HTML mail collapsed repeated whitespace and temporary staff passwords could include invisible leading/trailing whitespace. Preserved internal spacing in the credential HTML, rejected leading/trailing whitespace for new temporary passwords without altering existing hashes, required confirmation on creation/replacement, linked directly to login, and clarified shared sign-in guidance. No authentication bypass or changes to stored existing passwords; an affected account can recover using an owner reset. Exact production cause remains unverified without the affected account and production diagnostics.
- Verified the real owner account-creation HTTP route for each front desk, main office and instructor using disposable MySQL and Redis, intercepted credential delivery, mixed-case emails, internal repeated spaces and special characters. Wrong password rejected, submitted/delivered password accepted, OTP required, first-password session blocked from workspace, new password accepted and old password rejected, then photo and existing branch authorization enforced. Credential delivery tests verify literal password values in both SMS and email representations. No live credential delivery or production deployment.

### 2026-12-21 — Owner editing and resetting existing staff accounts
- Follow-up request: admin can edit staff name, email and phone and reset passwords for any staff account, sending the new login credentials by SMS and email. Retained existing owner-only contact/name editor; expanded the existing temporary-password reset endpoint and UI from pending accounts to all staff accounts, including active accounts. Confirmation required, current registered contacts used, owner/target rows locked with owner permission rechecked, new password hashed, first-password flag set, existing sessions revoked and reset audited atomically. Existing OTP credential fingerprint invalidates previous challenges. Owners resetting their own account return to sign-in. Updated README, architecture, scope and security guidance. No migration required.
- Verified via real disposable Nest HTTP route that authorized contact/name editing saves values and revokes old sessions, non-owner reset fails, active-account reset sends the replacement credentials to updated email/mobile, current session and previous password fail, and the temporary password receives OTP then requires password replacement. Four staff OTP/email tests passed, full lint/build/typecheck passed after the functional edits. Providers intercepted, no production deployment. Existing progress history and prior user changes preserved.

### 2026-12-21 — Include deployment commands after every code change
- Request: always provide a copyable deployment command set in chat after any code change, including the immediately preceding staff login and password reset update. Added the standing requirement to AGENTS.md and recorded the preference for future sessions. Verified the prior code changes are still local and the aaPanel/PM2 deployment guide specifies the API/web process names, workspace builds and readiness endpoint. Provided Mac commit/push and server pull/build/restart/verification instructions, including optional site-specific Nginx cache clearing. No database migration is required for this release. No deployment performed. This documentation-only update requires no build or code test.

### 2026-12-21 — Resolve divergent main branches before release
- Request: resolve Git pull failure caused by divergent local and remote main histories. Local commit da5061a contains the staff login/reset update and deployment instruction; remote main 43caaf8 merged the server branch. Verified the remote tree matches the common base 82f3d10, including the previously applied migration fix, so neither side requires source conflict resolution. Merged origin/main into local main without rewriting history; automatic merge completed cleanly. The staff changes and remote commit history are preserved. The merge will be committed locally with this progress entry. Publication and production deployment remain pending; no application source changed during reconciliation, so the prior successful build and integration test evidence applies.

### 2026-12-21 — Six-character minimum for all account passwords
- Request: change every user account password minimum to six characters and update all UI references. The shared account password schema now accepts 6–128 characters for staff and student first-password changes, account settings, staff creation/reset, owner/test-student setup and attendance device creation, including the kiosk setup command. Existing student temporary-password creation already used six. Staff temporary passwords retain whitespace validation. Login accepts existing credentials as before; OTP, password confirmation, hash storage, role checks and session revocation remain in effect. Updated new-password and account-creation UI labels, HTML minimum lengths, English/Sinhala/Tamil translations, credential email guidance, scope, security and deployment documentation. No migration required.
- Verified full lint/API and web production builds/typechecking, plus all four local staff OTP/email tests in a disposable MySQL/Redis environment. Extended real HTTP tests to accept six-character staff temporary, first-change and reset passwords and attendance device creation/login, reject five-character creation, reset and password changes, and preserve prior OTP and access checks. Student first-password and both settings routes share the tested password schema; their live account flows were not independently exercised. Searched for stale 10/15-character password requirements with no remaining active references. No production deployment. Provide Mac publication and server build/restart/cache/readiness commands in chat.

### 2026-12-21 — Main office inherits front-desk privileges
- Request: Main Office employees need all Front Desk permissions in addition to existing main office operations. Granted main office access to branch front-desk cashier search, enquiry mutations, payments, student account provisioning and correction, card issuance, fleet maintenance/fuel and expense linking, and notebook lesson entry. Preserved owner-only administration, DMT permissions, instructor restrictions and branch assignment checks. Main office can select among assigned branches, while front desk keeps its single-branch workflow. Updated staff and mobile navigation, main office dashboard shortcuts and metrics, registration, payments, fleet, handover and training screens so newly permitted operations are available at normal entry points. Updated README, scope, architecture and security. No migration required.
- Full lint, production builds and typechecking passed. Local disposable MySQL/Nest HTTP tests verified main office enquiry creation, cashier search, student card issuance, existing DMT read, payment collection, student account provisioning, maintenance and fuel writes, denial of unrelated branches and owner-only vehicle creation. All four staff OTP/email tests passed with isolated Redis and delivery intercepted/disabled. Initial wider module test selected the wrong instance of the invitation provider, allowing an attempted SMTP delivery to a fictional example.test test account; corrected provider selection and explicitly disabled SMTP and SMS in the isolated test. Repeated rapid tests hit shared Redis login limits, so final test used a temporary independent Redis process that was stopped afterward. Two training-service tests passed including main office notebook entry, handover expense linking and rejected unrelated branch/instructor operations. Updated credentialed registration/fleet integration expectations but did not run those external-account tests or production/browser verification. Deployment pending user execution.

### 2026-12-21 — Digital ID design previews
- Requests: show a new employee ID concept without implementation, then separate visual concepts for owner/admin, main office, Diamond senior instructor, Gold instructor, Silver assistant instructor, front desk and student. Generated preview-only fictional designs and provided them in chat. User subsequently chose to retain the current ID card design. No identity card design or assets were changed in the application.

### 2026-12-21 — Owner-requested staff and student ID photo recapture
- Request: keep existing digital ID design and allow owners to require a new photo for any staff or student account when the existing photo is inappropriate. Added the owner-only `/identity/owner/:kind/:id/recapture` action, with origin and target validation, owner-role recheck under a transaction, removal of the old stored portrait and an audit record. Reused the existing nullable portrait and validated camera capture, with no migration. The stable QR, login credentials and unrelated account records remain intact. Added photo status and a confirmation-backed recapture action to staff/student User Management and localized labels. Both staff and student protected API identities deny access while the portrait is missing; the student shell is now mounted inside its portrait gate so capture is possible before workspace data is fetched. Active portals lock immediately when a protected API returns the photo-required code, or on the five-second visible-session status poll/focus check. A valid recapture restores the same session's workspace; password/OTP onboarding requirements still apply. Updated scope, architecture, security and README.
- Verified full lint, API/web production builds and typechecking. All four local staff OTP/email integration tests passed with disposable MySQL, isolated Redis and disabled live delivery/GPS. Extended the real Nest HTTP fixture to test student and staff initial photo gate, owner-only recapture, foreign-origin rejection, denial of protected operations on existing sessions, invalid JPEG rejection, successful replacement and restored access, stable QR values, changed portraits, and audit records. Updated external student access fixture for the new server-side photo requirement. In headless Chrome with intercepted fixture API and fake camera, student initially sees the capture screen without loading private profile data, captures a photo, sees the live workspace, returns to the blocking capture screen when the saved photo is cleared during the session, and regains workspace access after another capture. Local test processes stopped. Live production deployment and camera hardware verification remain pending. No database migration required.

### 2026-12-21 — Main office branch membership clarification
- Request: confirm whether multiple main office employees can belong to one branch. Verified staff create/edit validation permits a main office account with one or more distinct assigned branches, and the staff_branches primary key is the staff/branch pair. Several different staff accounts may share a branch. Explained that each account needs a separate email. No code or deployment changes required.

### 2026-12-21 — School-wide main office student operations
- Request: a Main Office employee is assigned to only one home branch but must manage students, payments and DMT records at any branch. Changed new/edited main office account validation and branch-selection UI to require a single branch. Existing multi-branch assignments are preserved until an owner edits them; no live data reassignment. Added a separate student-operations branch list that exposes all branches to main office roles without expanding the actual branch membership used by fleet, GPS, vehicle handover, training or attendance. Granted school-wide enquiry, registration, payments, student account provisioning/correction, card, document, DMT, learner progress, and branch pricing reads. Main office Users directory supports student contact/name edits, student ID view/print and student portrait recapture; staff-account and staff-ID operations remain owner-only. Student overview aggregates and branch selection are school-wide; other operational metrics remain assignment-scoped. Updated role descriptions, navigation, branch selectors, scope, architecture and security. No migration required.
- Verified full lint, production API/web builds and typechecking. All four local HTTP/OTP/email integration tests passed using isolated Redis and disposable MySQL with live providers disabled. Verified main office cannot create an account with multiple branches, has one regular branch and both student branches, can create cross-branch enquiries and read pricing/cashier, issue a card, save DMT, take payment, provision and edit a student account, view and require student ID recapture, and read the other branch's student overview. Main office remains denied unrelated fleet operations, owner-only vehicle creation and staff recapture. Front desk still sees only its assigned branch, is denied cross-branch cashier and student directory management. Updated credentialed registration tests for missing branch errors; external tests and production browser verification remain pending. No deployment performed.

### 2026-12-21 — Back navigation on inner portal pages
- Request: add a Back button to every inner page. Added one shared, localized keyboard-accessible Back control to the staff and learner workspace shells, including office workspaces and nested curriculum route. It follows same-portal browser history when available and falls back to the appropriate portal home or curriculum parent for direct entry; a per-session route trail supports browsers without the Navigation API. Existing in-page list/editor controls remain available. Home pages remain uncluttered. Verified staff-to-payment-to-staff and student progress/profile/back navigation through real Next pages with intercepted fixture API in headless Chrome. Also verified the legacy learner page redirect. No database migration.

### 2026-12-21 — Real dashboard data across staff and student portals
- Request: the production owner overview screenshot shows zeroes where real data is expected; investigate all roles and any pages with sample or missing data. Reviewed actual overview queries, role scopes, registration date windows, fleet availability, student pages and demo references. Read-only local MySQL checks showed the old overview returned nonzero activity but owner all-branch fleet totals counted only complete branch-eligible vehicles (2 of 9 active vehicles in the local fixture). Replaced branch JSON_TABLE/boolean filter parameters with explicit parameterized branch predicates, split DMT exam arrays into separate compatible queries, added all-date registered learner totals beside period counts, and included active unassigned fleet in the owner global total. Staff and student dashboard data refresh while visible; unavailable results show an error/dash rather than an invented count. Student profile now returns registered package payment totals, paid and balance from its own ledger and actual licence issue date. Student payment shortcut and profile show recorded balances; journey reflects recorded DMT milestones; removed demo fallback from live student dashboard and redirected legacy public sample routes to authenticated student pages. Updated scope, architecture, security and README.
- Verified staff roles against read-only local MySQL totals (owner 16 learners/9 active vehicles). Tested on isolated MariaDB 10.11.19 using seeded branches, registrations, vehicle, completed lesson and scheduled exam, with correct role-specific counts. The previous query also returned correct counts on that isolated MariaDB fixture; the exact cause of all-zero production screenshot is not established without production data/API access. Temporary MariaDB full setup encountered an unrelated existing finance migration 035 collation failure, so the dashboard-specific test applied relevant migrations through 034 plus 043/044 and passed. Temporary server stopped. Expanded disposable Nest/MySQL/Redis HTTP tests for owner, main office, front desk and instructor, older registration totals, nonzero DMT counts and student payment totals; all four passed. Full lint/build/typecheck passed. Browser fixture test passed for all assertions, including nonzero staff dashboard, student payment balance, legacy redirects and back navigation; first run encountered temp-directory cleanup race, rerun passed. No live provider sends or production deployment; no migration required.
