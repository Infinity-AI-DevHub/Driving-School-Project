# Architecture

Production uses the root PM2 ecosystem configuration to run one Next.js instance on loopback port 3600 and one NestJS instance on loopback port 4600, behind the same HTTPS Nginx origin. The production API default is 4600; development retains its local port configuration.

## Foundation

Use a TypeScript npm workspace. Next.js owns rendering and interaction. NestJS is the authority for validation, access policy and business writes. MySQL 8.4 stores durable records through the mysql2 pool. Socket.IO over WebSocket carries live updates and Redis distributes events across API instances. The initial implementation exposes process and dependency health plus a payload-free infrastructure socket. The Redis adapter is required at startup. After startup, readiness fails if either data service becomes unavailable, while the liveness route can still respond. See [NestJS WebSocket adapters](https://docs.nestjs.com/websockets/adapter).

Deploy the web and API behind a TLS reverse proxy with WebSocket upgrade support. Prefer a shared origin in production and route the API and Socket.IO paths to NestJS. Scale the API horizontally once there is load evidence. Manage production databases, secrets, backups, monitoring and incident access independently of the local Compose setup.

## Learner frontend

The learner routes share a Next.js App Router layout with mobile bottom tabs and a desktop sidebar. Route pages own content and isolate browser interactions in small client components. The preview keeps fixtures in the learner feature and uses URLs for navigation and deep links, so lessons can later read from authorized API endpoints without changing the navigation structure. Technical diagnostics use a separate `/system` route.

## Domain design

Build a modular monolith. Give identity, branches, learners and documents, scheduling, exams, training, fleet, communications, payments, payroll and accounting their own Nest modules when implemented. Controllers and gateways adapt requests. Application services coordinate use cases and transaction boundaries. Repositories own SQL and provider adapters own external protocols. Modules expose operations through explicit interfaces. Add versioned SQL migrations and a migration runner with the first domain schema. Review indexes, foreign keys and rollback implications with each migration.

Use one learner journey with dated stage changes, a responsible role and next actions. Separate training completion, exam outcomes and licence issuance. Preserve the originating branch on transactions after learner transfers. Enforce booking overlap protection for all three resources in a transaction, including shared resources across branches. Store instants in UTC and present schedules in Asia/Colombo. Persist money in fixed-precision decimals and keep financial postings auditable. Preserve historical rates and prevent duplicate settlements and postings with explicit business keys and idempotency.

## Staff identity

The staff UI signs in through NestJS. MySQL stores accounts, branch memberships and hashed session tokens. Staff sessions expire after eight hours and sign-out revokes the current session. Only an owner can create branches or staff accounts. Organization-wide owners and assigned-branch memberships determine the branch list returned by the API. Owner creation and branch or account creation write audit records in the same transaction as the change. A trusted setup command applies versioned SQL and initializes the first owner.

Instructor title is staff identity metadata. Assistant Instructor, Instructor and Senior Instructor all use the same instructor access role. The owner updates titles through an audited account operation. An existing account without a stored instructor title displays Instructor.

The owner directory edits staff identity and branch assignments in a single audited transaction. A front-desk account has one assigned branch. The staff workspaces open that branch automatically and use the authorised branch ID for their API requests. Access or sign-in email changes revoke existing staff sessions. Student account edits update the linked registration and sign-in mobile atomically and revoke student sessions when that mobile changes. Booking, pricing, DMT and handover history keep their existing account and registration IDs.

Staff overview metrics are computed from registrations, training bookings, the latest DMT revisions and fleet handovers. The read-only endpoint filters by the authenticated actor's branch scope and additionally by instructor for instructor-specific activity. Only the owner and main office receive DMT aggregates. Counts and trend buckets use Sri Lanka dates. The overview returns aggregate counts without learner identities.

## Student identity

Student accounts are linked directly to a learner registration and use a separate cookie and session table from staff. The profile lookup derives the registration from the authenticated session and exposes an enrolment and exam summary. A separate student endpoint retrieves the issued card using the same session-derived registration. The shared sign-in routes staff email and student mobile credentials to their existing authentication APIs. Signed-in students use the shared learner shell, dashboard and route structure. Student sign-in shares Argon2id, normalized mobile formatting and the Redis rate-limit mechanism with existing infrastructure. Local account provisioning is restricted to fictional registration email addresses and loopback web origins. Production activation remains a separate workflow.

Both student and staff accounts have a persistent digital ID provisioned on first access. The QR encodes an opaque random identifier scoped to the account type. Self-only endpoints return it with private no-store responses. The QR identifies the holder to authenticated workflow operators. Session authentication and workflow authorization are evaluated separately.

The shared student and staff portal shells require first-time portrait setup before displaying workspace content. The browser captures a square frame from its front-camera preview, allows a retake and sends the confirmed frame to the authenticated account endpoint. The API validates and re-encodes the bounded JPEG and saves it once on the account. The self-only digital ID response includes the sanitized portrait.

## Theory learning

The registration captures the learner’s theory medium. The server holds the localised lecture catalogue and mock question keys. Each exam attempt stores medium, paper, answers, timestamps and score. Database UTC time governs expiry. Student-session ownership and the DMT gate apply to all course, answer and review endpoints, with writes serialized against the registration row used by DMT revisions. A written pass anywhere in the official revision history permanently closes theory access. A later scheduled written date reopens practice following failure or absence when no pass exists.

The learning service estimates active reading from recent foreground browser heartbeats and stores explicit read confirmation. Authorized branch staff can see reading, exam and lesson-request summaries. Historical preferred-date requests remain available in staff reports.

## Practical training

The registration price snapshot is the allowance source for each purchased class. Branch staff assign one instructor and matching fleet vehicle per class. A booking preserves its original instructor, branch and vehicle through its slot and vehicle references. Paid extras are recorded separately with receipt references and the recording staff member. Identical booking and receipt retries consume no additional lessons.

Slots are one-hour blocks aligned to the clock in Asia/Colombo and stored in UTC. An instructor can publish a given hour at one branch only. Booking locks the registration and branch to serialize allowance checks and vehicle or learner conflicts. An active instructor/hour key prevents overlapping slots. Each slot has a capacity, and the branch lock serializes seat allocation and changes. Vehicle sharing is allowed within the same group slot. Student rescheduling moves the same booking and lesson credit. Instructor rescheduling moves the slot with every booking. Cancellation preserves the history and releases all affected credits. Schedule changes retain previous times in an audit table. The client refreshes the schedule while visible. The server rechecks availability before accepting a booking.

A confirmed DMT written pass gates every student training operation. The assigned instructor or owner scans the same account-level student ID at start and completion. The server verifies the booked registration, instructor, branch, time window and stored attendance state. Completion records topics, a score out of 100 and optional feedback. Attendance transitions and their staff audit entries commit together.

The dashboard-light reference is served from a separate authenticated student training endpoint. It checks the same confirmed written-pass gate before returning the guide. Symbol images are bundled static assets with no learner data. The theory catalogue and mock papers do not include this reference.

## Branch registration

The registration API applies staff identity and branch scope to each request. Front desk and owners can submit the paper application and issue a card. Assigned main office staff can list summaries. The list omits identity and contact fields. MySQL assigns the permanent reference, and the registration stores the submitting staff member and time. The submission UUID and normalized payload digest make identical retries by the original actor return the same record. An optional existing paper reference is retained as application data. Card issuance records the first issuer and time atomically, so retries preserve the original issuance.

Front desk can open an enquiry as a prefilled registration. The registration transaction locks the enquiry, creates the registration and links the records together. The document checklist records physical receipt and the signed application accepts private, re-encoded page images. The server reports payments and balances in minor units from the saved package total. Each payment has a unique request ID and receipt number. The learner row lock prevents parallel payments from spending the same outstanding balance. The payment desk searches the selected authorised branch and reuses the learner ledger. Cash tender is stored in minor units with its receipt, and change is derived from tender minus the amount credited to the ledger. An uncertain client response can be retried with the same request ID while the checkout is open. Card terminal approvals and bank transfers are recorded using a reference supplied by the cashier.

Handover expenses may be linked once to a matching fuel or completed maintenance record on the same vehicle. The link does not insert another expense or post a journal entry.

### DMT case tracking and exam records

Assigned main office employees and owners can manage a DMT record as soon as the learner is registered. Each changed save appends a revision with the staff actor and timestamp. Optional DSR, MT and certificate identifiers are saved in the existing revision JSON and displayed in the DMT update history. Omission by legacy clients preserves saved values; explicit null clears them. The registration row is locked during updates and a stale revision is rejected to prevent overwriting another officer’s changes. The issued-card API projects only the printable reference and dates from the latest revision. Front-desk employees see that projection on issued cards.

The branch register provides DMT queue filters for missing documents, scheduled follow-ups and issued licences. Main office reviews the existing registration checklist and signed-application images. A separate versioned case record stores paperwork status, follow-up notes and confirmed licence issuance. Issuance requires accepted paperwork and an issue date on or after the most recent completed practical pass and no later than the current Sri Lanka date. Case updates lock the same registration row as exam revisions and write an actor audit entry in the transaction. A later exam correction leaves the recorded licence evidence available for staff review.

## Provider integration

Text.lk uses a server-side v3 adapter with a Bearer token and a bounded timeout. The explicit DMT SMS action validates the authenticated officer, branch, saved exam date and learner mobile. MySQL reserves a dispatch before contacting the provider and records its outcome. The unique key prevents repeat sends even when the provider outcome is uncertain. Redis limits send requests per staff account. When enabled, the API timer selects next-day scheduled exams and retests from the latest official revisions starting at 09:00 Sri Lanka time. A retest takes precedence over a scheduled exam on the same date for automatic reminders. The worker rechecks the official revision under a registration lock before reserving a dispatch. Automatic and manual actions share the dispatch key, and a null requesting actor identifies a scheduled send. The provider call runs outside the transaction. An abandoned reservation or uncertain provider outcome requires review and prevents a duplicate send. Provider delivery receipts remain pending. Automatic learner messages use reviewed three-language templates selected from the registered application theory medium; the rendered text is saved with each outbox entry. The direct credential and exam SMS paths select the same medium. The owner composer can filter and validate recipients by medium, and the provider uses its documented plain-text JSON message payload for Unicode.

The payments module reports disabled checkout until a provider is selected. No checkout or webhook processing is exposed.

## Training pricing

MySQL stores the vehicle-class catalogue, package lesson plans and charges, and standalone hourly rates. Only the owner role can mutate these records. Changes are attributed in the staff audit log. Package revisions protect concurrent price changes, and registrations snapshot their selected lesson counts, class labels and quote so later catalogue edits preserve historical totals. The registration form requires a package. The API retains legacy unpriced input compatibility and existing rows remain readable. Fleet registration validates new vehicle classes against the active catalogue.

A branch inherits the default catalogue prices unless an owner saves a package or hourly rate override. The registration branch determines the quote on the server. Discounts can be fixed LKR amounts or percentages of the training charge, rounded to the nearest rupee. Government charges are added separately. A change to a branch package price advances the shared package revision so open forms must refresh before submitting. Branch overrides and resets include the branch in the audit record.

The migration runner records completed migration names under a database lock. The finance migration selects the database's validated utf8mb4 collation, and stored tracker and employee ID expressions explicitly trim CHAR values to remain consistent under MariaDB SQL padding modes. MySQL and MariaDB 10.11 migration and initial-owner initialization were verified in isolated schemas.

## Fleet administration

Fleet routes use staff identity and verify branch scope on lists, detail reads and every mutation. The active vehicle registry stores a normalized unique plate. Migration 043 adds archival timestamps and a generated unique active plate key, preserving historical foreign keys while allowing explicit re-registration. Owner-only deletion locks the vehicle, checks active handovers, lessons and outstanding maintenance, closes its current GPS assignment and appends an audit event in a single transaction. Active fleet, training and handover queries exclude archived vehicles; automatic GPS import skips archived-only plates. Historical lesson and finance records retain their references. Fuel and maintenance keep actor attribution, date, odometer and fixed-precision cost. A vehicle-level transaction serializes mutations and prevents branch or vehicle mismatches. Maintenance transitions retain an audit entry. The branch list derives the next service due date and the greatest recorded odometer, and the vehicle view aggregates fuel totals.

## Vehicle handover

The driver selects an eligible assigned or fully configured shared vehicle. Instructor eligibility comes from training categories assigned at that branch and eligible booked vehicles. Teaching requires a matching training booking. Other purposes require notes. A row lock on the vehicle prevents concurrent active handovers. Pending requests expire after one hour. A verified office release keeps the vehicle checked out until return.

The QR contains an opaque reusable employee identifier. Release and return each check the scanned identifier against the driver and validate their respective workflow states. A separate authorized staff member confirms keys were handed over. MySQL records request, release and return timestamps and actors. Expenses record amount, purpose, author and a private re-encoded receipt image on the handover. The driver and authorized branch staff can access those records. Expense entries are separate from fuel quantities and maintenance jobs.

## Realtime and background jobs

Keep HTTP and MySQL authoritative. After committing a domain change, use a transactional outbox for events that must survive restarts. Use workers for provider delivery, reminders and telemetry processing when those features land. Consumers must tolerate retries and duplicates. Redis Pub/Sub transports ephemeral broadcasts and clients refetch authoritative state on reconnection. Use WebSocket-only transport to avoid polling affinity requirements.

For domain sockets, authenticate the handshake and authorize every subscription, room join and inbound action. Derive branch and lesson scope on the server, expire lesson access at the scheduled boundary and revoke access on assignment or permission changes. Version event payloads and send only fields needed by each audience. Apply connection limits and backpressure before enabling high-rate telemetry. Keep WegaGPS provider credentials and raw telemetry server-side.


Split checkout records one payment ledger row with a normalized tender breakdown. The request ID, balance check and audit entry apply to the checkout as a whole. An instalment schedule is a revisioned snapshot of the remaining balance and the paid total when it was saved. Later collections apply against the earliest due amount first. Revising the schedule covers the current outstanding amount and retains previous revisions.

Account appearance preferences are stored per authenticated staff or student account and applied by the shared portal shells. A student display name is a portal preference. Official registration and identity records continue to use the registered name. Contact changes are pending records until an owner records a verification decision. Approval locks the account and request, checks the current contact still matches the submitted snapshot, updates the contact and any corresponding sign-in identifier, and records the decision and previous value in one transaction. Direct owner edits also record historical contact values.

The employee and student digital credentials use one fixed-size card renderer for preview and print. The print layout isolates the card from portal controls. Owner lookups reuse the same credential builders and write an audit event without recording the portrait or QR value.

Bulk ID printing uses the existing credential builders and one owner-authorised batch lookup with individual access audit entries. The browser arranges and scales the shared card renderer on A4 sheets, preserving the ID-1 aspect ratio and existing QR. The server returns credential data for selected accounts only and does not store generated print sheets.

The practical curriculum follows vehicle class codes from Pricing. Owners save ordered revision snapshots in MySQL. Attendance completion validates the selected labels against the current class curriculum under a shared class lock and persists those labels with the booking. Later curriculum changes leave completed booking records intact.

### GPS tracking

The WegaGPS API adapter authenticates server-to-server and consumes a session-cookie WebSocket for ongoing telemetry. A one-time snapshot on connection initializes positions and device states. The app writes only the latest valid mapped fix, tracker state and distance counters to MySQL, and the browser refreshes authenticated fleet snapshots every eight seconds. Only newer fixes advance position and mileage. Mileage increases by positive changes in the provider distance counter and carries forward at tracker replacement. The registered opening odometer anchors the first link.

Historical routes and summaries are retrieved on demand within effective per-vehicle tracker link intervals. Student and instructor report access is enforced before making provider requests. Lesson reports use attendance timestamps and support shared vehicle data for group sessions. The route renderer separates disconnected intervals and samples large tracks for display. Report and socket payloads are bounded, and short-lived report caching reduces duplicate provider requests.

### Operational SMS

New operational notices share a MySQL outbox with owner-composed messages. Business-event writes join the originating transaction. The worker claims pending rows atomically before calling Text.lk and rechecks live learner contacts, appointment state and reminder eligibility. It expires stale messages and records ambiguous outcomes without resending. Owner submission keys make retries idempotent. Selected recipients are normalized and deduplicated, confirmed against the preview, and sent individually for per-recipient outcomes. The existing DMT dispatch table continues to deduplicate manually sent and automated exam reminders.

### Interface localization

Migration 024 adds a validated English, Sinhala or Tamil preference to both account types. The authenticated Settings API updates only the acting account. The web interface applies the preference to the document language and translates interface text through a shared catalogue with English fallback. The browser remembers the last interface choice for the shared sign-in page. The learner’s registered theory and exam medium is stored and applied independently.

Translate UI labels at render time and keep submitted option values, payment types, workflow statuses and curriculum topic keys stable. Translate built-in names only at readout, keeping operator-entered values unchanged. Localized booking dates retain the Sri Lanka time zone.

The owner's **All branches** map also shows unlinked WegaGPS trackers. The stream keeps a bounded in-memory snapshot of the provider's tracker names and latest positions. The snapshot does not create fleet records or feed odometer, lesson, or movement-alert workflows. Confirm fleet details and link a tracker to activate those workflows.

Owners can pair a tracker from its card. Existing-vehicle replacement checks the expected active tracker under a vehicle lock and preserves assignment history. Register-and-link saves the vehicle and its initial tracker assignment in one MySQL transaction, using the same fleet registration validation.

The tracking page distinguishes an open WebSocket from the last newer valid fix received on it. The owner’s unfiltered view shows the live receipt timestamp, and vehicle and tracker rows show individual fix times. The page also refreshes when the user returns to its tab.

GPS parity checks compare identical query windows and normalize provider knots, metres and observed millisecond counters. Detailed vehicle reports use WegaGPS summary speed when available; lesson speed is derived from valid attendance-window samples. The socket bootstrap retrieves explicitly identified last-known records omitted by the latest-position list. Older locations remain marked stale. The owner GPS workspace adds named provider geofences, geofence visits, report exports, tracker health and branch-filtered activity. Route replay, stop positions and event positions use the authorized report window, with event points matched by the provider’s position ID. Linked vehicle statistics remain bounded by assignment periods.

A WegaGPS fleet import creates an owner-only unassigned vehicle record for each distinct plate-like tracker label and links unique matches in one transaction. Unknown branch, make, model, licence class, fuel and opening odometer remain null. An owner completes the record in Fleet before it enters branch operations and may leave its branch null for shared training and handovers. Imported last-known positions are available for the owner map. Mileage deltas can accumulate after linking, with no absolute odometer displayed until an opening reading is saved. The import preserves existing mappings and leaves duplicate tracker labels for manual review.

Shared office form and secondary-action styles load in the root layout so control appearance is independent of route navigation. Feature styles own local layouts and registration print styles.

Fleet Insights derives textual totals and per-vehicle charts from the same scoped report rows. Missing readings contribute neither a value nor a synthetic zero. The owner audit view reads append-only staff audit entries. New tracker changes retain the previous and new tracker IDs, and new vehicle edits store before and after fields in the same transaction. Earlier entries have no fabricated detail. WegaGPS events and audit history remain provider evidence rather than app user actions.

Fleet Insights uses Sri Lanka day boundaries for multi-day trends and tracks metric coverage and provider failures separately from reported zeroes. An owner can enable daily delivery to the in-app report list. The background job stores one report per completed Sri Lanka day, uses a database lock to coordinate workers, and retries incomplete provider requests. Changes to the schedule are recorded in Fleet Audit.

If the explicitly referenced last-known provider position is flagged invalid, the stream may keep its coordinates in memory for the linked fleet map. The map uses that fallback only when the assignment has no verified stored fix and labels it unverified. The fallback does not enter the persistence, mileage, movement alert, or lesson reporting paths.

Registration drafts have their own persistence and use the eventual registration request ID to associate successful submission and cleanup. DMT queues are derived from branch-scoped document, latest exam and paperwork records. Overdue instalment counts and their filtered directory share the same calculation using the latest payment plan and payments recorded against it.

Employee attendance uses branch-bound kiosk credentials and sessions in separate tables and a separate cookie. Owner-only attendance provisioning validates a branch and attendance-prefixed username, hashes the password with Argon2id, creates the account and records the staff audit event atomically. A staff-row lock serializes punches and a unique generated key allows only one open shift per employee. Check-out closes the existing shift with a server timestamp. Staff authorization reads the current shift on every protected request. Off-shift employees can reach the attendance status, their existing digital ID and sign-out.

Student account provisioning is a branch-scoped transaction that locks the learner registration, checks recorded payments, normalizes the personal mobile and creates a unique account requiring a password change. The forced password change updates the account and revokes all student sessions in one transaction. Existing student accounts retain their current login behavior.

### Admin-authored learning catalog

Lesson video attachments and per-question video references are stored in the existing catalog JSON, independently from the existing image/media reference. The server validates uploaded video MIME and normalizes allowlisted YouTube video URLs to their video ID in canonical watch links. The learner UI creates a lazy privacy-enhanced iframe from the canonical link. Mock attempts preserve the video fields in their snapshot, and uploaded-video access follows the existing published-content/attempt, language, vehicle class and written-pass gates.

The owner catalog stores independent theory categories, lessons, practical materials and mock papers with revision-checked updates. Authored IDs begin at 1000 so existing theory progress and built-in papers retain their identifiers. Published authored exams copy their question set into each new attempt. Editing or deleting the catalog entry leaves attempts reproducible. Deleting a category moves its lessons into the default Theory list.

Migration 032 imports the original theory cards, driving instructions, road-sign captions, mock exams and dashboard guide into the catalog. Imported lesson and paper numbers remain stable within each language, and existing mock attempts are backfilled with their original question snapshots. Student learning APIs read the catalog for both imported and newly authored entries.

### HR and payroll

The owner-only HR controller uses the existing staff session and request-origin authorization. MySQL stores effective-month payroll rules and employee pay profiles, a unique company-wide monthly payroll register and a dedicated actor audit trail. Monetary amounts use integer cents. Attendance uses the Asia/Colombo month window, groups overlapping shift time without double-counting it, splits overnight shifts, and derives regular and overtime minutes after the configured unpaid break. Monthly salaries use the configured workday divisor for unpaid days. Daily and hourly wages can use documented approved units when attendance needs correction.

Drafts snapshot rules, employee profiles, attendance totals and source shift IDs, APIT decisions and calculation details. Recalculating and lifecycle transitions use revision checks and transactions. Finalization checks period close, a post-close draft, known employee coverage, reviewed APIT, attendance exceptions and current policy and profile revisions. Finalization freezes the register and enables payslips and CSV. Payment recording stores one reference and timestamp against the finalized register. Corrections to an already finalized month can be documented as adjustments in a later period.

### Finance cash book

Migration 035 adds cash, bank and clearing accounts, categories, manual postings, supplier bills, settlement matches and finance audit entries. SQL views project source-controlled movements without copying learner tender, extra-training, fleet, handover or paid payroll rows. Fuel and maintenance capture their branch at posting. The fleet copy is canonical once a handover receipt is linked. A handover finance match must be removed before linking, so account assignments cannot silently disappear. Finance settlement and fleet linking lock the same handover expense. The finance view preserves receipt access for the linked expense.

Learner receipts use applied tender cents. Paid payroll contributes its net payout and uses the recorded payment date. Fleet costs remain visible but enter settled cash flow after confirmation. Manual transfers create opposite account movements; consolidated money-in and money-out totals exclude both legs. Bill payments and learner refunds lock and validate the remaining source balance. Manual posting retries compare the original payload hash. Corrections append a unique reversing entry. Settlement matches use revisions and retain a tombstone on removal.

Fleet activity requests only summaries, trips and stops for aggregate metrics. Activity and daily trend calls use bounded batches and return available partial results.

### Learner locations

Registration writes a confirmed marketing pin to a separate table in the registration transaction. Draft pin coordinates are stored with draft values. Submitted addresses and all registration reads retain their existing representation. Only owners can list confirmed points for export. The default lookup matches normalized multilingual address phrases against an indexed local MySQL catalogue of Sri Lankan OpenStreetMap roads, landmarks and mapped houses. An OSM extract becomes an atomically refreshed index through an offline import. A private Nominatim search endpoint can override the local lookup. Town-level results are excluded and registration accepts an application without a pin.

Registration document evidence is persisted separately from the physical checklist and signed application in migration 038. Optional GS and service-letter flags are stored with the application snapshot and old applications retain their standard requirements. Required document status is derived from physical receipt and at least one corresponding evidence page. Registration and payment transactions can commit while document evidence and signature are pending. Branch-authorized main office document writes use the same private image validation and audit path as front desk and owner writes.

Registration welcome, payment amounts and balance snapshots, DMT schedule/result/marks changes, paperwork and permit updates, and lesson completion notices use the existing transactional SMS outbox. Receipt request and DMT revision identifiers prevent duplicate queueing on retry. Scheduled instalment reminders use the latest payment plan and recheck outstanding amounts at dispatch, with separate due-day and previous-day keys. Account provisioning remains independent of payments and registration notices.

Shared vehicles retain a null permanent branch assignment. Migration 044 adds a foreign-keyed vehicle-to-branch relation for shared vehicles limited to selected branches; zero rows means all branches for a complete shared vehicle. The existing single home-branch column remains for single assignments. Fleet, GPS, handover and training queries share the branch-scope predicate. Owner creation, editing and register-and-link writes update assignments transactionally; active handovers and incompatible pending lessons block branch restriction changes. Handover eligibility evaluates instructor qualification within the requesting branch, the handover carries the actual branch, and the vehicle lock serializes concurrent requests across branches. Practical slot bookings and moves lock the relevant vehicle when checking conflicts across branches. Pending tracker imports lack complete details and cannot be borrowed. Fleet mutations require owner access for registration and assignment changes.

Migration 039 adds feedback conversations and immutable linked activity snapshots. Student endpoints resolve the registration from the student session and select only its own learning activity; owner endpoints require the owner role. The owner inbox queries learner identity and branch details separately from the student-facing conversation. Migration 040 expands expense types without changing the finance source projection. Tyre repair and inflation can link the corresponding repair or maintenance record. Migration 041 adds group notebook submission IDs and per-booking provenance; each group transaction validates branch, class, written pass, allowance, actual times and clashes, then completes or creates normal training bookings.

Migration 042 adds DMT update history, private evidence and date-specific notification preferences. Exam and case saves append actor-attributed snapshots within their existing transactions; custom records use a separate idempotent submission ID. Explicit SMS opt-in controls new update notices and automatic reminders for new scheduled dates. Old scheduled dates with no preference retain prior reminder behaviour. The reminder worker rechecks opt-out under the registration lock. Directory search and filters are server-side and preserve pagination. Both portal navigation rails scroll independently on desktop with a browser-stored collapse preference.

The GPS workspace treats geofence boundary requests independently from the live fleet refresh. Temporary boundary failures retry after 15 seconds and clear their local warning on success. The fleet refresh continues at its existing eight-second interval with a contextual warning during transient failures.

The web root redirects to the shared login. A common client response handler redirects authenticated portal paths to login when an API request returns HTTP 401. Multipart learning uploads and authenticated media checks use the same handler. Staff attendance and student profile polling detect invalid sessions while the workspace is idle, and kiosk status is checked every ten seconds while visible. Focus and online events refresh session status. Ordinary connectivity errors and HTTP 403 retain their existing recovery or access-control behaviour.
