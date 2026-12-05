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
