# Architecture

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

The owner directory edits staff identity and branch assignments in a single audited transaction. Access or sign-in email changes revoke existing staff sessions. Student account edits update the linked registration and sign-in mobile atomically and revoke student sessions when that mobile changes. Booking, pricing, DMT and handover history keep their existing account and registration IDs.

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

Slots are one-hour blocks aligned to the clock in Asia/Colombo and stored in UTC. An instructor can publish a given hour at one branch only. Booking locks the registration and branch to serialize allowance checks and vehicle or learner conflicts. A unique slot reference prevents instructor double bookings. The client refreshes the schedule while visible. The server rechecks availability before accepting a booking.

A confirmed DMT written pass gates every student training operation. The assigned instructor or owner scans the same account-level student ID at start and completion. The server verifies the booked registration, instructor, branch, time window and stored attendance state. Completion records topics, a score out of 100 and optional feedback. Attendance transitions and their staff audit entries commit together.

The dashboard-light reference is served from a separate authenticated student training endpoint. It checks the same confirmed written-pass gate before returning the guide. Symbol images are bundled static assets with no learner data. The theory catalogue and mock papers do not include this reference.

## Branch registration

The registration API applies staff identity and branch scope to each request. Front desk and owners can submit the paper application and issue a card. Assigned main office staff can list summaries. The list omits identity and contact fields. MySQL assigns the permanent reference, and the registration stores the submitting staff member and time. The submission UUID and normalized payload digest make identical retries by the original actor return the same record. An optional existing paper reference is retained as application data. Card issuance records the first issuer and time atomically, so retries preserve the original issuance.

### DMT exam records

Assigned main office employees and owners can manage a DMT record as soon as the learner is registered. Each changed save appends a revision with the staff actor and timestamp. The registration row is locked during updates and a stale revision is rejected to prevent overwriting another officer’s changes. The issued-card API projects only the printable reference and dates from the latest revision. Front-desk employees see that projection on issued cards.

## Provider integration

Text.lk uses a server-side v3 adapter with a Bearer token and a bounded timeout. The explicit DMT SMS action validates the authenticated officer, branch, saved exam date and learner mobile. MySQL reserves a dispatch before contacting the provider and records its outcome. The unique key prevents repeat sends even when the provider outcome is uncertain. Redis limits send requests per staff account. Delivery confirmations, automated jobs and generalized SMS templates remain separate follow-on features.

The payments module reports disabled checkout until a provider is selected. No checkout or webhook processing is exposed.

## Training pricing

MySQL stores the vehicle-class catalogue, package lesson plans and charges, and standalone hourly rates. Only the owner role can mutate these records. Changes are attributed in the staff audit log. Package revisions protect concurrent price changes, and registrations snapshot their selected lesson counts, class labels and quote so later catalogue edits preserve historical totals. The registration form requires a package. The API retains legacy unpriced input compatibility and existing rows remain readable. Fleet registration validates new vehicle classes against the active catalogue.

## Fleet administration

Fleet routes use staff identity and verify branch scope on lists, detail reads and every mutation. The vehicle registry stores a normalized unique plate. Fuel and maintenance keep actor attribution, date, odometer and fixed-precision cost. A vehicle-level transaction serializes mutations and prevents branch or vehicle mismatches. Maintenance transitions retain an audit entry. The branch list derives the next service due date and the greatest recorded odometer, and the vehicle view aggregates fuel totals.

## Vehicle handover

The driver selects an eligible branch vehicle. Instructor eligibility comes from training categories assigned at that branch and eligible booked vehicles. Teaching requires a matching training booking. Other purposes require notes. A row lock on the vehicle prevents concurrent active handovers. Pending requests expire after one hour. A verified office release keeps the vehicle checked out until return.

The QR contains an opaque reusable employee identifier. Release and return each check the scanned identifier against the driver and validate their respective workflow states. A separate authorized staff member confirms keys were handed over. MySQL records request, release and return timestamps and actors. Expenses record amount, purpose, author and a private re-encoded receipt image on the handover. The driver and authorized branch staff can access those records. Expense entries are separate from fuel quantities and maintenance jobs.

## Realtime and background jobs

Keep HTTP and MySQL authoritative. After committing a domain change, use a transactional outbox for events that must survive restarts. Use workers for provider delivery, reminders and telemetry processing when those features land. Consumers must tolerate retries and duplicates. Redis Pub/Sub transports ephemeral broadcasts and clients refetch authoritative state on reconnection. Use WebSocket-only transport to avoid polling affinity requirements.

For domain sockets, authenticate the handshake and authorize every subscription, room join and inbound action. Derive branch and lesson scope on the server, expire lesson access at the scheduled boundary and revoke access on assignment or permission changes. Version event payloads and send only fields needed by each audience. Apply connection limits and backpressure before enabling high-rate telemetry. Keep WegaGPS provider credentials and raw telemetry server-side.
