# Security and privacy

- Deny access by default. Enforce role, branch, ownership and active lesson boundaries on the server for every protected HTTP and socket operation. Add negative access tests with each protected feature.
- Use secure, HttpOnly session cookies and CSRF protection for state-changing cookie-authenticated requests. Rate-limit login, activation, password reset, uploads and provider endpoints. Use an audited password hashing library with Argon2id. Activation and reset links must use random, single-use tokens stored as hashes with expiry and revocation.
- Store learner files in private object storage. Check access before issuing short-lived download links. Enforce allowed file types and sizes and scan uploads before use. Never include identity documents, credentials, exact coordinates or tokens in logs or analytics.
- Parameterize SQL and validate input at entry points. Apply least privilege to database accounts, storage and provider credentials. Keep separate environments and never commit secrets, live data or customer documents.
- Verify provider messages, signatures and replay constraints according to provider documentation. Reconcile payment webhooks against authoritative transaction references and expected amounts before posting. Audit privileged changes and use reversing entries for finalized financial corrections.
- Define retention, expiry, restores, incident ownership and redaction with the client. Protect backups and transport with encryption. Require approval before any production migration, destructive operation, external send or handling of live client data unless explicitly authorised.
- The foundation exposes limited health information. Use internal readiness access in production and enforce upstream request limits and TLS. Implement authentication and authorization before publishing any business endpoint or event.

- Staff sign-in applies Argon2id password hashing and Redis login rate limits by source address and email. Staff mutations require the configured web Origin, and sessions use opaque tokens in HttpOnly, SameSite=Strict cookies. HTTPS web origins use Secure, host-prefixed cookies. Loopback HTTP is reserved for development. Configure trusted ingress and edge limits before production.
- Practical bookings use the authenticated registration and its saved package and paid credits. Office writes enforce branch membership. Instructors publish their own hours and see their own bookings. The owner has school-wide access. Attendance scans require the instructor on the booking or the owner.
- Digital IDs encode an opaque, persistent random account identifier with no personal details. Return it only from authenticated self endpoints with no-store caching. Treat a scan as identification and verify the acting staff session, branch, booked student, time and attendance state separately. Do not log codes or retain camera frames. A copied QR can identify the same card, so operators verify the person presenting it.
- Vehicle handover checks branch, role, booking ownership and vehicle constraints on the server. Vehicle eligibility is validated when checkout is requested. Release and return require a separate authorized office actor and the persistent employee QR matching the driver on the relevant handover. A released request cannot be released again. The database stores authorized release and return actors with their timestamps.

- First-sign-in profile portraits are cropped JPEG derivatives stored in private account records. Validate dimensions and size, decode and re-encode the frame, and drop metadata before persistence. Authorize capture from the signed-in account and return the portrait only from that account's no-store digital ID endpoint. The interface accepts live camera capture and offers no file picker. Browser media input alone cannot attest that a physical camera supplied the image.

- Handover expense receipts are bounded JPEG derivatives. The server decodes and re-encodes them before saving, strips metadata, and returns the receipt only to the authorized driver or branch staff with no-store caching.

- Account editing requires owner authorization on the server. An owner cannot remove their own owner access. Staff role, branch or sign-in email changes revoke existing staff sessions. Student sign-in mobile changes revoke existing student sessions. Audit entries identify the acting owner and target account without storing contact details in the audit entry.

- Signed application images are normalized before private storage. Reads are branch scoped and served without caching. Payment creation validates the saved package balance under a registration lock. Demo username aliases are disabled by default and require loopback API, database and web settings in development.


### DMT cases and reminders

Case reads and changes require main-office access to the selected branch or an owner account. The case save checks the revision, validates licence evidence against the existing official practical result, and writes an actor audit event. Keep follow-up notes limited to paperwork and contact actions. The reminder worker uses the registered mobile and the exam type and date. The dispatch log stores provider status and reference without recording the recipient or SMS text. Automatic delivery requires explicit API configuration and uses the same unique dispatch key as manual messages.

Front-desk account creation and editing require exactly one assigned branch. Staff session authorisation blocks front-desk accounts with missing or ambiguous assignments until an owner corrects the account. Branch-specific API operations still validate their branch against the authenticated assignment.

Vehicle registration requires the owner role in the fleet API. Front-desk maintenance and fuel actions remain scoped to the officer’s assigned branch.

Payment desk search and payment recording require front-desk branch authorisation or the owner role. Overpayment checks, receipt creation and the cashier audit event run together under the learner row lock. Collect a transaction reference for terminal and transfer payments. Keep card numbers, security codes and bank credentials out of receipt references.

Account contact review is owner-only. Public account settings responses contain current contacts and request status, while the review endpoint contains the proposed and previous values. Password changes require the current password, use Argon2id, and revoke current sessions. Approval of a changed sign-in contact revokes existing sessions and sign-in checks the credential snapshot again before issuing a new session.

Personal ID routes use the authenticated account. The owner identity route verifies the owner role before retrieving another person’s portrait or stable QR and audits each successful access. ID responses disable caching. A printed credential carries the same QR as its portal equivalent, and scans still use the normal server-side attendance and handover checks.

The bulk ID lookup requires the owner session and a valid request origin. It rejects duplicate targets, caps a batch at 50 accounts, disables caching and audits each credential retrieved.

Only owners may edit a vehicle class curriculum. The API rejects stale changes, audits each saved revision and validates submitted attendance topics against the booked class.

GPS tracker mapping and the provider tracker directory require the owner role. Fleet reads enforce branch membership, instructor lesson reports require the booked instructor and branch, and student lesson reports require registration ownership. GPS API responses disable caching. Provider credentials, session cookies and raw network metadata remain server-side. Device metadata sent to the UI excludes contact, telephone and hardware identifiers. OpenFreeMap receives basemap tile requests for the map viewport. The provider key should grant read-only access to the driving school’s devices and reports.

The GPS map’s **My location** control requests device location only after the viewer activates it. The app does not upload or store those coordinates. The basemap still requests OpenFreeMap tiles for the viewport. Turning off the control or leaving the map ends location tracking.

The SMS centre requires owner access. Message creation verifies origin, rate-limits owner submissions and requires confirmation of a specific recipient set. Pending messages retain delivery details. Terminal records clear message bodies and retain a masked recipient, delivery status, and provider reference. Scheduled alerts carry no payment balance or examination result in their SMS body. Text.lk secrets stay in the private API environment.

The language preference endpoint validates the supported locale and request origin, and updates only the authenticated staff or student account. Browser storage holds only the locale code. User-entered records and identity data are displayed from their original values.

Unlinked WegaGPS tracker names and latest map positions are returned only to the owner on the unfiltered fleet view. Branch views and branch staff receive only registered vehicles within their permitted scope. Unlinked positions are held in memory only.

Provider-wide zones, tracker health, direct tracker history, raw downloads and fleet activity require the owner role. Direct tracker access checks membership in the provider account. Branch and lesson telemetry retains its existing linked-vehicle and attendance-window scope. Export formats and windows are allowlisted, returned as attachments and size-limited.

Only owners can import WegaGPS vehicles, view unassigned records or edit vehicle details. An unassigned record has no branch ID and is excluded from branch-scoped fleet, training and handover queries. Imports and edits are recorded in the staff audit log.

Fleet audit reads are owner-only. Fleet write paths append change details with the action and authenticated actor. The audit UI has no update or delete operations and stores no credentials or provider tokens in its change details.

Fleet trend analytics, report scheduling, and provider capability checks require owner access. Diagnostics expose allowlisted tracker readings and aggregate network metadata. Camera checks return availability only. Provider stream addresses, network identifiers and credentials stay server-side. Capability checks query command types without dispatching a command.

Saved registration drafts are scoped to their author and branch and require registration-write access. Responses are marked no-store. One draft can be kept per staff and branch, with explicit discard and deletion on matching registration submission. Draft contents stay in the database, including incomplete personal details, and are excluded from learner lists and payment records.

Attendance kiosk login is rate limited and stores only a password hash and hashed session token. A kiosk session can record employee ID punches only for its configured branch. The kiosk rejects owner and student IDs. Owners can revoke active kiosk sessions. Staff sessions do not authorize new protected requests off shift, while student sessions and lesson attendance retain their existing authorization. Stable employee QR codes identify the credential presented and can be copied. Keep the phone in a supervised area when physical presence assurance matters.

Text.lk balance and gateway diagnostics require owner access. The backend reads the provider balance with its private token and converts failures into a fixed set of messages. WegaGPS connection and storage diagnostics are returned only to the owner. Branch staff and students receive generic availability messages where an operation cannot be completed.
