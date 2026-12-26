# Ruwansiri Driving School Platform

A multi-branch driving school platform for managing enquiries, learner registration, training, examinations, licence completion, fleet use and finance.

## Workspace

- `apps/web` contains the Next.js App Router frontend.
- `apps/api` contains the NestJS HTTP API and Socket.IO gateway.
- `infra` contains local MySQL and Redis services.
- [Project scope](docs/SCOPE.md) records the source proposals, open decisions and delivery milestones.
- [Architecture](ARCHITECTURE.md), [security](docs/SECURITY.md) and [progress](PROGRESS.md) guide implementation.
- [Agent instructions](AGENTS.md) apply across the workspace.

## Production deployment

Follow the [aaPanel and PM2 deployment guide](docs/DEPLOYMENT_AAPANEL.md) for `https://app.ruwansiri.com`, including a fresh database and first-owner-only initialization. Copy the production environment examples, build the workspaces, and run `pm2 start ecosystem.config.cjs` to bind the web and API to loopback ports 3600 and 4600 respectively.

## Local development

Use Node.js 24, npm and Docker Compose.

```sh
npm ci
cp infra/.env.example infra/.env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
docker compose --env-file infra/.env -f infra/compose.yaml up -d --wait
npm run dev
```

If Compose is installed as the standalone `docker-compose` command, use it in place of `docker compose`.

The web app runs at http://localhost:3000, the API at http://localhost:3001/api/v1 and the infrastructure socket at http://localhost:3001/infrastructure. MySQL and Redis bind to loopback on ports 3307 and 6380. Local sample credentials are for development only. If you change the database settings, update both environment files. MySQL uses its initialization values when the data volume is first created.

`GET /api/v1/health/live` checks the API process. `GET /api/v1/health/ready` checks MySQL and Redis and returns HTTP 503 when an infrastructure dependency is unavailable. The frontend diagnostics at `/system` show these checks and open a WebSocket connection to the infrastructure namespace. Run `npm run check` for lint, type checks and builds.

To stop local services while retaining MySQL data, run `docker compose --env-file infra/.env -f infra/compose.yaml down`.

## Portal entry and sessions

Run `npm run dev -w @ruwansiri/web` and open http://localhost:3000. The root route redirects to `/login`. Sign in using a staff email, student mobile number or attendance kiosk username. The shared login opens the appropriate authenticated workspace.

The supplied Ruwansiri logo is used on the shared login, portal navigation, attendance kiosk, loading screen and browser tab. PNG and WebP versions are bundled in `apps/web/public/brand`.

Expired or revoked sessions automatically return staff, students and attendance kiosks to login, including when an idle workspace detects expiration. Temporary network failures display a connection message and the existing session-status checks continue when connectivity returns. Staff workspace access is independent of recorded attendance.

Apply migration 055 to enable **Forgot password?** on the shared login. Staff enter their registered email. Students enter their registered phone, email, NIC and registration number. A matching account gets the same six-digit password reset code by email and SMS. The code expires after five minutes. After choosing a new password, sign in again. Staff still verify their normal sign-in code. The existing SMTP mailbox and SMS gateway must both be enabled.

## Staff accounts

With the local services and example environment files configured, build the API and run the migrations:

```sh
npm run build -w @ruwansiri/api
npm run db:migrate -w @ruwansiri/api
```

Initialize the first owner from a trusted terminal. Replace the example email and name. The password is read from standard input and must have 6–128 characters.

```sh
printf 'Initial owner password: ' >&2
IFS= read -rs staff_setup_password
printf '\n' >&2
printf '%s\n' "$staff_setup_password" | npm run staff:owner -w @ruwansiri/api -- owner@example.test 'School Owner' '0712345678'
unset staff_setup_password
```

The terminal commands above use Bash or Zsh. The setup command rejects a repeat after an owner exists. Start the apps with `npm run dev`, open http://localhost:3000/login and sign in as owner. Create branches before assigning instructor, front-desk officer or main office accounts. An owner has access to all branches. Other accounts can view their assigned branches. Use fictional accounts for local testing.

Account password change/reset and deactivation are pending, along with signed application uploads and learner activation. Production needs HTTPS and the web and API under the same site for session cookies. Keep the migration and owner initialization commands restricted to trusted operators.

To run the staff access integration tests against a disposable local database, create a one-branch instructor fixture and set `STAFF_TEST_EMAIL`, `STAFF_TEST_PASSWORD` and `STAFF_TEST_BRANCH`. Run `npm run test:staff -w @ruwansiri/api`. Optional `STAFF_TEST_API` and `STAFF_TEST_WEB_ORIGIN` override the local defaults.

## Branch registrations and student cards

Apply the migrations before using `/office/registration`. From `/staff`, front-desk officers, main office staff and owners can open a new application and save it. Front desk opens its one assigned branch automatically. Main office staff have one assigned home branch and can select any branch in learner registrations, payments and DMT; their Users workspace manages students across all branches. In a new application, browse single-vehicle or bundled training packages, search by vehicle or class, and compare the lesson counts and prices. MySQL assigns a reference such as `RS-000001`. Use **Issue student card** on a saved registration to record the issuance and open the printable card. Main office employees can review registration summaries and issued cards and manage DMT records for their assigned branches. Owners can manage DMT records in any branch.

The form records that the learner signed the paper declaration. Signed application images, deposits and instalments can be handled from the branch register. External DMT submissions remain pending. Students can view their own issued card in the signed-in portal. The printable card follows the photographed form. It prefills the membership number, registration date, name, address, phone, NIC and requested vehicle classes. The card fills its written and practical test slots, SM/MT reference and retest date from the latest DMT record. Payment and signature lines are for manual completion.

To run the registration integration tests against a disposable local database, create a front-desk account assigned to one branch and a main office account with access to the same branch. Set `REGISTRATION_TEST_FRONT_DESK` and `REGISTRATION_TEST_MAIN_OFFICE` to their emails and `REGISTRATION_TEST_PASSWORD` to their common fixture password. Run `npm run test:registration -w @ruwansiri/api`. Optional `REGISTRATION_TEST_API` and `STAFF_TEST_WEB_ORIGIN` override the local defaults. This test creates a fictional registration and issues its card.

### Main office DMT operations

From a learner’s row in the branch register, select **Open DMT case** to enter the SM/MT reference, learner’s permit received date, written and practical attempts and their outcomes, and the next retest date. Save the record and reopen the issued card to print the updated dates. The card has three date slots for each exam type and omits cancelled attempts. The DMT editor retains the full list. Staff enter these records manually.

Open the branch DMT queue to find registrations with missing documents, scheduled follow-ups or issued licences. A case shows the branch’s document checklist and signed application, paperwork status, follow-up date and notes. Record the licence number and issue date after the paperwork is accepted and a practical pass is recorded. Main office staff manage their assigned branches, and owners can manage every branch. Staff handle submissions and correspondence directly with DMT.

## SMS and payment gateway settings

SMS defaults to disabled. To enable Text.lk, set `SMS_PROVIDER=textlk`, `TEXTLK_API_TOKEN` to the real token, and `TEXTLK_SENDER_ID` to an approved sender ID in the API's private environment. Restart the API after applying migrations. The placeholder token cannot enable sending. The backend uses the [Text.lk v3 Bearer-token API](https://text.lk/docs/send-sms/).

Main office staff and owners can open a learner’s **DMT case**, select a saved future or same-day exam or retest, and confirm **Send exam SMS**. The application sends to the learner’s registered Sri Lankan mobile. It records provider acceptance separately from delivery and submits each learner, exam type and date once. For a rejected or uncertain result, review the Text.lk dashboard before contacting the learner. Set `DMT_AUTO_REMINDERS=true` alongside valid Text.lk settings to enable automatic reminders. The API checks every minute from 9:00 a.m. Sri Lanka time on the calendar day before the exam or retest. A date first saved during that window is eligible at the next check. The worker uses current dates and skips cancelled exams, past dates and invalid learner mobiles. The case lists recorded SMS outcomes. A matching manual or automatic dispatch uses the same record and an uncertain send is held for provider review.

Run `npm run build -w @ruwansiri/api` and `npm run test:sms -w @ruwansiri/api` to verify the adapter with intercepted requests. Run the registration suite with SMS disabled against a disposable local database.

`PAYMENT_PROVIDER=disabled` is the payment integration placeholder. The API reports online checkout as unavailable. Provider credentials, checkout creation and webhook processing will be configured once the payment gateway is selected.

## Shared sign-in and student portal

Open `/login` for all accounts. Staff sign in with their email and password, then verify the one-time code sent to both their registered mobile and email. Newly created staff must replace the temporary password before signing in again with a fresh code. Staff complete digital ID setup before entering their assigned workspace. Students use their registered mobile number and land at `/student` in the designed learner portal. The student can view their own enrolment, recorded payment balance and paid amount, written and practical exam records, licence progress and issued digital student card. The root redirects to sign-in, and legacy learner routes redirect to the authenticated student portal. The shared Back control appears on inner staff and student pages. Instructor allocation and confirmed practical scheduling are available after a recorded written pass. Online payments and production activation are pending.

For local testing, register a fictional learner using a `.example` email and a Sri Lankan mobile format, and note the numeric part of the registration reference without leading zeroes. Build the API and apply migrations. Pipe a password of 6–128 characters to `npm run student:test-account -w @ruwansiri/api -- <registration-id>` from a trusted terminal. The command requires a loopback web origin. Sign in using the registered mobile number without its leading zero. To run the integration test, set `STUDENT_TEST_MOBILE`, `STUDENT_TEST_PASSWORD` and `STUDENT_TEST_REFERENCE`, then run `npm run test:student -w @ruwansiri/api`.

## Fleet

Open **Staff portal → Open fleet** to register vehicles, schedule maintenance or repairs, and log fuel against a vehicle. Maintenance jobs can be marked in service, completed or cancelled. The fleet view shows the highest recorded odometer, service due dates and per-vehicle fuel totals. Fleet maintenance and fuel entries support receipt references. Vehicle handover expenses support receipt images. Charging entries remain pending. Fleet tracking opens the GPS workspace and uses the WegaGPS odometer once a tracker supplies a distance counter.

Owners register vehicles and manage all branches. Front desk and main office staff can record maintenance and fuel for their assigned branches. Apply migrations before opening the fleet workspace. To test against a disposable database, set `FLEET_TEST_OWNER`, `FLEET_TEST_FRONT_DESK`, and `FLEET_TEST_MAIN_OFFICE` to test account emails and `FLEET_TEST_PASSWORD` to their shared fixture password. Run `npm run test:fleet -w @ruwansiri/api`. Optional `FLEET_TEST_API` and `STAFF_TEST_WEB_ORIGIN` override local defaults. The test creates fleet records.

## Training pricing

Apply migration 007 to load the June 2026 catalogue. Open **Staff → Pricing** to review the training packages, vehicle classes and separate hourly rates. The owner is the pricing administrator and can add or edit records and mark them inactive. Front-desk staff select a package during registration and check the discount box only when the learner requests the listed discount. The server calculates the quote, stores a copy with the registration and rejects stale package revisions. Use the branch selector in **Pricing** to set branch-specific package prices and hourly rates, or restore the shared defaults. Choose a fixed discount amount or a percentage of the training charge.

Hourly rates are available for reference. Hourly booking, payment collection and charging remain pending. New fleet vehicles use active class codes from the same catalogue.

## Theory learning and exam practice

Apply migration 008. Select Sinhala, English or Tamil as the theory medium on the trainee application. Existing registrations without a saved medium use English. A learner opens Theory after sign-in and sees eight short theory modules, four driving instruction modules, six road-sign reference groups and five original mock papers in their medium. Each paper is a different 40-question selection from a shared 48-question bank, with a 60-minute limit and a 30/40 practice pass mark. Answers are saved while the exam runs. After submission or expiry, review shows the score and correct answers for mistakes or omissions.

From the branch register, **Learning progress** shows read status, estimated active reading time, practice attempts and lesson requests. A recorded written failure or absence pauses practice until the office records a later written sitting. A confirmed written pass dated on or before today in the latest official record closes protected theory access. A correction to that result re-evaluates access. Scheduled, failed, absent and cancelled attempts, optional marks and reasons, and retest countdowns appear on the student dashboard. The student portal then opens My lessons for practical booking. Historical preferred-date requests remain in the learning progress report.

The driving instructions use original short summaries based on the [Perera Driving School tutorials](https://pereradrivingschool.lk/tutorials-english/). The supplied WebP road-sign library lives in `apps/web/public/road-signs/library` and references the [Sri Lanka road signs article](https://en.wikipedia.org/wiki/Road_signs_in_Sri_Lanka), with file-level attribution at `/road-signs/credits.html`.

Research references: [OpenExamPrep light-vehicle written practice](https://open-exam-prep.com/practice/lk-dmt-light-vehicle-written), [Kiruba Learners exam-paper index](https://kirubalearners.com/driving-licence-exam-papers-tamil-sinhala-english/) and [DMT new licence process](https://dmt.gov.lk/index.php?Itemid=164&id=48&lang=en&option=com_content&view=article). The in-app lessons and questions were authored for this project. Run `npm run build -w @ruwansiri/api` and `npm run test:learning -w @ruwansiri/api` to verify catalogue coverage.

## Practical training

Apply migration 055. Select the vehicle classes an instructor teaches when creating their staff account, or update them under **Staff → Users → Edit staff account**. The migration imports classes from existing instructor assignments. Add classes manually for instructors with no assignments on record. Reassign current learners in a class before removing it. Office training assignment offers instructors with the matching branch and class. In **My Lessons**, students see branch instructors grouped by their purchased classes, with each code and label.

Apply migration 009. Open **Staff → Training** or use the **Training** link on a learner’s registration. Office staff select a branch instructor and a matching vehicle for each purchased class. Record extra lessons only after receiving payment, with the amount and receipt reference. Instructors or the branch office publish one-hour slots in Sri Lanka time and can withdraw open slots.

After a confirmed written pass, students sign in and open **My lessons**. They can book available times within the allowance from their registration package and any paid extras. The instructor selects the booked student and records individual driving periods. Attendance is recorded on the first start, then the instructor completes the booking with feedback. The front desk can enter paper notebook records. Existing QR-started sessions can still be finished using the student’s digital ID; camera scanning uses [ZXing Browser](https://github.com/zxing-js/browser) and requires HTTPS outside local development.

A local practical test student can be provisioned using the same fictional-account setup as the theory test student, with a package-backed application, an office-recorded written pass, instructor and vehicle assignments, and published slots.

Run `npm run test:training -w @ruwansiri/api` after building the API. Set `TRAINING_TEST_DATABASE_URL` to a local MySQL test connection with permission to create and drop a temporary schema.

In **My Lessons → Dashboard lights**, students with a confirmed written pass can browse the supplied dashboard illustrations by category or search across the guide. The first version uses short English explanations. The vehicle handbook is the reference for a specific model. Critical warning guidance was cross-checked against the [Ford owner’s manual](https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/CG3964en-202307-20231024102400.pdf#page=141).

## Vehicle handover

Apply migrations 010 and 013. In **Staff → Vehicle handover**, an instructor selects an eligible assigned or shared vehicle, chooses a purpose and links a booked learner for teaching or enters notes for other trips. Request checkout opens the driver’s digital ID automatically. Authorized office staff scan the ID to release the keys and scan it again on return. Record vehicle expenses against the handover with an attached receipt image, taken on a phone or selected from the device. Production browser scanning requires HTTPS.

## Digital IDs

Apply migration 011. Students can open **Digital student ID** from Profile or My Lessons. All staff roles have **Digital ID** in the staff header. The same QR is available on every sign-in. Scans are verified against the selected booking or vehicle handover before the operation is accepted.

On the first sign-in without a saved profile portrait, staff and students open the front camera, capture a frame and confirm it for their digital ID. Existing accounts complete setup on their next sign-in. Owners can open **Staff → Users**, edit any staff or student account, and choose **Request ID photo recapture**. Confirming removes the old portrait, blocks workspace API access immediately and reopens the capture screen in active portals. The same QR and existing account credentials remain in use. Camera permission and HTTPS are needed on production devices. [Browser camera access](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

Apply migration 014 for instructor titles. Owners can choose **Assistant Instructor**, **Instructor**, or **Senior Instructor** when creating an instructor account, and update the title in the staff directory. All three use the instructor access level. Their digital IDs show the title and its colour scheme.

Owners can open **Staff → Users** to search and edit staff or student accounts. Staff edits include name, sign-in email, mobile number, access role and assigned branches. Owners can reset any staff password from the staff editor. Enter and confirm a temporary password (6–128 characters, without leading or trailing whitespace). The account receives the new credentials by SMS and email, existing sessions are revoked, and the next sign-in requires OTP verification and a new password. Student edits include names, email and sign-in mobile.

The staff overview uses live branch counts. The owner can filter by branch and select a 7-, 30- or 90-day activity window. Select a chart period to inspect its total or a branch bar to filter the dashboard. Workspaces and branch and staff administration remain available below the charts.

Apply migration 015 for group practical training. Instructors choose the maximum number of students when publishing a slot. In **Training → Availability**, instructors can move or cancel an upcoming slot for everyone. In **My Lessons**, students can reschedule their own upcoming bookings or see any cancelled bookings and rebook the returned lesson credit.


Apply migration 016 for the front-desk workspace. Open **Learner registrations → Enquiries** to create and convert enquiries. Choose **Documents & payments** on a registration to track the physical checklist, file signed application images, record collected deposits or instalments, and print receipts. In **Vehicle handover**, eligible fuel, maintenance and repair expenses can be linked to matching Fleet records. Accounting posting and online checkout remain separate.

For local fictional fixtures only, enable `DEMO_LOGIN_ENABLED` on the API and `NEXT_PUBLIC_DEMO_LOGIN_ENABLED` on the web. Demo aliases are restricted to the six configured fixture accounts. Use the owner, front desk, main office, instructor, student or practical student demo username. Demo credentials are kept in the private local fixture notes.


### Front-desk payment desk

Open **Staff → Payments** and search by student name or registration number. Review the balance, choose a deposit or instalment, and enter a partial amount or use **Full balance**. For cash, enter the tender received to calculate change. Record approved card-terminal payments or confirmed bank transfers with their transaction reference. The app saves the payment and issues a printable receipt with the cashier, method and amount. Previous receipts can be reopened from the learner’s payment history.

Apply migration 018 for cash tender on receipts. Card and bank-transfer settlement takes place through their respective external channels. Online gateway checkout still requires a selected provider.


Apply migration 019 for split tenders and instalment schedules. **Create schedule** lets a cashier divide the current outstanding balance across up to twelve due dates. Payments reduce the oldest unpaid instalment first. **Split** lets a cashier allocate one checkout amount among cash, card and bank transfer. The whole checkout receives one receipt with a tender breakdown. Confirm card or transfer settlement through its external channel before recording it.

On mobile the bottom bar shows three destinations and **More**. When a destination opens from More, it appears in the bottom bar until another destination is selected. Available destinations follow each account’s permissions and the student’s theory or practical stage.

### Account settings and contact approvals

Apply migration 020. Staff and students can open **Settings** from their navigation. The page supports a display name, text-size presets, reduced motion, and changing a password with the current password. Mobile uses a more compact initial text size, and **Device default** restores the responsive setting.

Submit a replacement email or mobile number for owner review. Owners open **Contact approvals**, verify control of the new contact with the account holder, then approve or reject. Approval activates the contact. Changing a staff email or mobile, or a student sign-in mobile, signs that account out. Past contact values appear only in the owner’s review history. A request to reuse a previous value requires confirmation before submission.

### Printing identity cards

Open **Digital ID** to view or print your own student or employee card. Owners can also use **User Management → Print ID** next to any staff or student account. Select **Actual size** or **100%** in the print dialog. Both cards use the ID-1 dimensions of 85.60 × 53.98 mm. A narrow screen can scroll the preview horizontally. Printed cards carry the same QR as the account’s digital card.

For multiple cards, select people in either User Management list and choose **Set up print sheet**. The selection carries across the staff and student lists. Choose A4 portrait or landscape, set a width from 60 to 180 mm, and choose cards per sheet and copies per person. Height follows the ID-1 proportions. The layout caps the count at the amount that fits and adds pages as needed. Each job supports up to 50 selected accounts and 100 total cards.

### Practical lesson topics by vehicle class

Apply migrations 021 and 050. As an owner, open **Training → Configure lesson topics**. In **Topic library**, add, edit, delete or reorder main topics and subtopics, then use **Vehicle class assignments** to select the relevant topics and subtopics for each class and save the curriculum. Existing flat labels seed the library, including each bracketed subtopic and existing class assignments. CE initially includes the full supplied list and other classes inherit the general list; owners can select the precise applicable topics. Instructors and students see the assigned hierarchy, with previous completed lesson labels retained.

Instructors see the booked class’s topics when they complete attendance. Students can expand the checklist for each class in their package from **My lessons**. Completed sessions retain the topic names recorded at the time.

### WegaGPS fleet and lesson tracking

Apply migration 022 and open **GPS tracking**. Owners can view every branch or select one. Front desk and main office can see their assigned fleet. The live map shows current ignition when an online tracker has a recent sensor observation, direction, last fix and recorded speed. Offline or expired ignition becomes unknown, while the last reported ignition remains available in the position details. The stale and moving filters help identify vehicles needing attention. Use the vehicle list to open the tracker link, odometer, position details, and historical route, summary, trips, stops and events. Date filters use Sri Lanka time and support periods of up to seven days.

In **Lesson archive**, owners can browse completed lessons across branches and instructors can browse sessions they taught. Students open their own route through **My lessons → Completed → View lesson route**. The report includes only explicit individual driving periods, displaying separate route segments and GPS-based distance and observed speed statistics.

`WEGAGPS_ENABLED=false` and `WEGAGPS_API_KEY=WEGAGPS_API_KEY_PLACEHOLDER` are the defaults in the API environment example. Set the actual account token in the private API environment and enable the feed when WegaGPS grants access. Owners can enter numeric WegaGPS device IDs before activation and browse the provider’s tracker directory after activation. Link trackers once their identities are confirmed. History is matched to effective tracker assignments, and the GPS odometer advances from the registered opening value once a provider distance counter reports. Availability depends on installed sensors, provider permissions and retention. The browser maps use MapLibre with OpenFreeMap Liberty tiles.

Run `npm run build -w @ruwansiri/api` and `GPS_TEST_DATABASE_URL=<local_mysql_url> npm run test:gps -w @ruwansiri/api` against a local MySQL account allowed to create a disposable schema. A live activation check must verify the account’s WebSocket session, device mappings, sensor readings, report availability and counter units.

### Text.lk SMS centre

Apply migration 023 and open **SMS centre** as an owner. Search for registered students or enter other Sri Lankan mobile numbers. Draft an announcement or start from a template, then review the message and deduplicated recipient list before confirming. A send can include up to 50 unique recipients. The history shows queued, accepted, rejected, skipped and uncertain outcomes. DMT exam and retest outcomes continue to appear on the learner’s DMT case.

The example environment uses `SMS_PROVIDER=disabled`, `TEXTLK_API_TOKEN=API_TOKEN_PLACEHOLDER` and `TEXTLK_SENDER_ID=SENDER_ID_PLACEHOLDER`. Once Text.lk approves the sender, set the real token and approved sender ID in the private API environment, then set `SMS_PROVIDER=textlk`. Previewing is available while sending is disabled. Enable `SMS_AUTOMATION_ENABLED=true` for registration confirmations, payment receipts, due-instalment reminders, practical booking confirmations and changes, lesson reminders, DMT exam and retest reminders, exam record updates and licence issuance notices. `DMT_AUTO_REMINDERS=true` can also enable exam reminders independently. Lesson reminders cover bookings approaching 24 hours before their start and skip lessons within an hour of starting.

`SMS_FLEET_ALERTS_ENABLED=true` enables the movement-without-handover alert when GPS and SMS automation are active. It uses recent GPS fixes and sends at most one SMS per vehicle, owner and Sri Lanka calendar day. The owner must have an approved mobile number in Settings. Keep this alert disabled until live GPS, recipients and handover timing are checked. [Text.lk API documentation](https://text.lk/docs/send-sms/)

### Interface language

Users can switch between English, Sinhala and Tamil in **Settings → Interface language**. The preference follows the account across devices. The shared sign-in page also has a browser-local selector. The catalogue covers shared navigation, sign-in, settings and common workflow labels across the portals, including registration, practical training, fleet, billing and identity cards. Some dynamic messages and authored content still fall back to English. The registered theory medium controls theory learning and mock exams.

Owners can use **GPS tracking → Fleet insights** to compare linked-vehicle activity and view tracker health. Select a tracker and open **Tracker history** to load its route, scrub replay, inspect events and geofence visits, or download XLSX, CSV, KML and GPX. On the fleet map, select a geofence to filter last-known vehicle positions by its boundary.

Open **Fleet → Unassigned vehicles** to complete an imported vehicle’s details. Verify the plate and enter the make, model, class, fuel type and opening odometer. Choose selected branches or Available to all branches. Its tracker stays linked when the record moves into the branch.

In **GPS tracking → Fleet insights**, load a three- or seven-day trend. The current day is partial. Under **All branches**, enable daily fleet reports to receive the previous completed Sri Lanka day's report in the same workspace. Tracker health includes raw readings where available and a read-only provider capability check.

On the live vehicle map, select a vehicle to pin its current location, recent stops, and GPS events with known coordinates. Choose the history window or filter by event type. Select a marker for its details, or choose **All vehicles** to return to the fleet view.

The staff home page opens role-specific tasks. Front desk staff can save one incomplete application per branch, then resume or discard it. Payment checkout shows the current balance, collection amount and remaining balance before the final confirmation. Main office staff can choose a DMT work queue. Owner attention links open the overdue instalment, released vehicle, and stale tracker views.

### Employee attendance

Apply migration 029. As the owner, open **Staff attendance → Attendance phones → Create attendance account**, select a branch, and set a username and password (at least 6 characters). The existing trusted terminal command `npm run staff:attendance -w @ruwansiri/api -- <branch-uuid> attendance` remains available. Additional kiosk usernames start with `attendance-`. Sign in through the shared login on the branch phone. Choose **Check in** or **Check out**, then scan the employee's digital or printed ID. Allow camera access on the phone and use HTTPS outside localhost.

Employees can open their digital ID from the workspace and record attendance at the branch phone. Staff can use their assigned workspace before check-in and after check-out. Owners can review recent shifts or sign out a phone from **Staff attendance**. Student lesson attendance remains in Practical training.

The staff access integration test requires a checked-out disposable instructor in the kiosk's branch. Set `STAFF_TEST_KIOSK_USERNAME` and `STAFF_TEST_KIOSK_PASSWORD` alongside the existing test credentials. Other operational HTTP tests using employees require those test employees to be checked in beforehand.

Owners can review the live Text.lk balance in **SMS centre**. A balance of 100 units or less shows a top-up warning. If the balance cannot be checked, the panel reports the issue without treating it as zero credit. The latest send issue gives a safe next step. Owner **GPS tracking** shows WegaGPS session, connection, snapshot and storage warnings above the map. Temporary fleet refresh failures retry automatically, and geofence loading has a separate warning and retry so a boundary failure does not interrupt live vehicle positions.

After recording a deposit or other payment, an owner, front-desk officer or main office employee can open the learner's Payments panel and choose **Create student account**. The student's registered personal mobile is the username. The system sends the temporary password to the student's registered mobile by SMS in the registered medium plus English for Sinhala or Tamil students, and by email in the registered medium. At first sign-in, they set their own password and sign in again. Main office staff can register students and save drafts within assigned branches.

Account setup sends the login URL, mobile username, temporary password, and first-sign-in instructions by Text.lk. Set `STUDENT_LOGIN_URL` to the reachable login page when the API's `WEB_ORIGIN` is local. This message uses the SMS provider setting independently of automated operational notices. The payment panel shows the provider outcome and can issue a replacement while the account is still awaiting its first password change.

### Author learning materials

Apply migration 031 and open **Staff → Learning materials** as the owner. Add a topic category, theory lesson, practical material, or mock exam. Choose the language, save a draft, then select **Publish for students** when ready. Theory lessons can go in the default Theory list or a published category. Practical materials appear after the written pass and only for learners registered in a selected vehicle class.

Use the visual editor for headings, emphasis, lists, quotes, code and tables. Use **HTML source** or **Import HTML** for a standalone HTML file. Attach a PNG, JPEG, WebP, MP4 or WebM file up to 10 MB to a lesson, dashboard guide or question. The separate Learning video section accepts an MP4/WebM upload and a YouTube video link, alongside any existing illustration. Students play the video directly in the lesson, dashboard guide or mock question. Public or unlisted YouTube videos must permit embedding. Imported formatting is rendered inside the existing lesson cards.

The mock exam editor supports adding, reordering, removing and copying questions from another exam. Complete 40 questions before publishing. Students use the existing 60-minute timer and 30-mark pass threshold. Edits apply to future attempts. Previous attempts retain their original questions and grading.

When adding or editing a theory or practical material in **Staff → Learning materials**, select its **Vehicle classes**. A student registered for any selected class can see the material when the other access conditions are met. Existing theory and dashboard guides without a class selection apply to all classes. Published practical lessons still require at least one class. Practical topic restrictions also apply when an instructor has planned the next lesson.

Apply migration 032 to load the original student learning content into the same admin catalog. Imported lessons keep their card layout and original illustrations. Use the card editor for imported theory content, the question editor for imported mock exams, and the dashboard editor for the dashboard-light guide.

### HR and payroll

Apply migration 034, then open **Staff → HR & payroll** as the owner. Choose a month and save the payroll settings. Under **Employee pay**, include or exclude staff and set each employee’s pay basis, rates, workday length and recurring components. Settings and pay profiles apply from the selected month until superseded. Use **Payroll run** to generate a draft, review attendance and enter approved overrides, earnings, deductions and APIT withholding. Enter a reviewed APIT amount for every payroll line, including zero where applicable. Generate the final draft after the Sri Lanka pay month closes, then finalize, print individual payslips, download the payroll register or record the completed payment using its reference.

EPF employee and employer minimums follow the [EPF contribution guide](https://epf.lk/?p=171). ETF is employer-funded at 3% under the [ETF Board guide](https://etfb.lk/welcome/). Configure the earnings base to match the employer's applicable rules and use the [IRD APIT guidance](https://www.ird.gov.lk/en/publications/SitePages/apit_tax_tables.aspx) when reviewing tax amounts. The workspace records payment and exports a payroll register. Bank transfers and statutory filings are handled separately.

### Finance cash book

Apply migration 035 and open **Staff → Finance** as the owner. The ledger reads posted learner receipts and their individual tender lines, paid extra lessons, fleet fuel and completed maintenance costs, handover receipts, and paid payroll. Linked handover expenses and fleet costs appear once. Review unsettled fleet and handover costs and enter their actual payment date and account. Create cash, bank and clearing accounts with opening balances on the first date tracked.

Use **Record transaction** for outside income or expenses, internal transfers and supporting receipt images. Open a learner receipt to record a refund against it. Supplier invoices and partial payments are tracked in **Bills and balances**. Reconcile transactions against a statement or cash count using its reference and date. Export date- and branch-filtered CSV with signed account movements, and use reversals to correct a posting while retaining its audit history. Record statutory payroll remittances when they are paid.

### Learner locations

Staff can set and confirm an optional street-level pin during learner registration. Pending and unconfirmed locations are excluded from the owner map. **Staff → Learner locations** shows confirmed pins and exports filtered CSV rows containing branch, registration month, latitude and longitude. The registered address is saved separately. Address suggestions use a local MySQL index of Sri Lankan OpenStreetMap roads, landmarks and mapped house addresses by default. MapLibre and OpenFreeMap display both maps. A private Nominatim endpoint remains an optional override.

Apply migration 037 and build the API. Import the [Sri Lanka OpenStreetMap extract](https://download.geofabrik.de/asia/sri-lanka.html) on a development or build machine. The extractor needs Python and PyOsmium for the import only. The running app searches indexed names in its existing MySQL server.

```sh
python3 -m venv /tmp/ruwansiri-osm-tools
/tmp/ruwansiri-osm-tools/bin/pip install osmium
/tmp/ruwansiri-osm-tools/bin/python apps/api/scripts/extract-sri-lanka-locations.py /path/to/sri-lanka-latest.osm.pbf > /tmp/ruwansiri-locations.jsonl
cd apps/api
node --env-file-if-exists=.env scripts/import-location-index.cjs < /tmp/ruwansiri-locations.jsonl
```

The import stages the index and swaps it in after validation. OpenStreetMap coverage varies, and a road match uses a point on the road that staff can adjust before confirming. The index contains public map data only. Do not commit the source extract or generated index.

### Learner document evidence and registration notices

During registration, select GS Certificate and Service Letter only when the learner must provide them. Save the registration and collect a deposit with documents still outstanding. The declaration and NIC issue date can be recorded as pending at registration. Open **Documents & payments → Documents** to mark physical receipt, capture or upload up to 12 evidence images per document (including conditional documents), and file signed application pages separately. Assigned front-desk and main office employees and owners can file documents. The DMT missing-document queue requires both physical receipt and filed evidence for each applicable document.

With Text.lk and `SMS_AUTOMATION_ENABLED=true`, new registrations queue a welcome SMS and every deposit or instalment queues a receipt confirmation with payment amount, total paid and outstanding balance. Student login creation is a separate explicit operation. Unpaid scheduled instalments prompt a reminder the day before and on the due date at or after 09:00 Sri Lanka time. Current booking, scheduling, DMT and licence changes queue notices, including friendly pass/fail messages and recorded marks when available. The existing SMS centre records dispatch outcomes.

### Shared fleet and notebook training

Owners can register a vehicle from any branch fleet or from **Fleet → Unassigned vehicles**. Select **Available to all branches** for an unrestricted shared vehicle or **Selected branches only** and check one or more branches. Both the Fleet registration and GPS register-and-link forms have the same selector. Apply migration 044 for the selection table. Complete its make, model, class, fuel type and opening odometer before borrowing. Branch-authorized staff can approve collection and return through the existing employee-ID workflow. The borrowing branch remains on the handover and finance expense without changing the vehicle’s permanent assignment. Instructors can choose roadside expense categories including tyre inflation, puncture repairs, towing and cleaning, with receipt photos.

Owners can edit or delete vehicle registrations from assigned or unassigned fleet lists. Authorized staff retain their existing vehicle view and branch-scoped operational access. Deleting a vehicle requires confirmation, removes it from the active registry and closes its GPS assignment while preserving past lessons, expenses and audit history. Resolve open handovers, active or upcoming lessons and outstanding maintenance first. An archived plate can be registered again explicitly.

Front desk and owners can use **Training → Record notebook session** to transcribe completed group training. Select the instructor, vehicle and session start or an existing booked session. Add each learner with actual start/end times, practiced topics, optional score and comments. Existing bookings are completed, and an unbooked lesson consumes its normal allowance. Records retain the entering officer and the actual lesson times.

### Private student feedback and learner directory

Students open **Feedback & support** to submit a complaint, suggestion, question or other message. Choose a related practical session, theory reading or mock attempt from the searchable activity chooser. Students see their own conversations and owner replies. Only the owner has **Student feedback**, with branch, category, status and search filters, learner information, linked activity details and review/reply controls.

The branch register supports server-side search by learner name, registration number, recorded phone and NIC. Combine class, language, card and registration-date filters with the existing DMT queues. Desktop staff and learner sidebars have independent scrolling and an expanded/collapsed preference saved in the browser.

### Learner SMS language

Automatic learner messages, including first-login credentials, welcome messages, payment receipts and reminders, booking changes and completion, and DMT notices, include Sinhala and English for Sinhala-medium learners, Tamil and English for Tamil-medium learners, and English for English-medium learners or registrations with missing medium. Both language versions are included in one SMS payload. Apply migration 051 for longer queued messages. The owner SMS centre filters recipients by registered medium, fills both language versions from templates, and requires a separate English version for Sinhala or Tamil free-form campaigns. Staff review the combined message before sending. Existing queued messages retain the original prepared text; no historical messages are resent.

### DMT update evidence and notification choices

The examination record accepts optional numeric marks on passed or failed attempts. The DMT identification numbers section stores separate optional DSR Number, MT Number and Certificate Number fields. Authorized main-office and owner users may add, change or clear those values in a later revision. The existing SM/MT reference remains available. On each exam or case update, the officer can choose to notify the student by SMS and attach up to three images. **DMT update history** retains the revision, actor, images and notification choice. Custom records have a title, date, optional marks and notes, with their own evidence and SMS choice. New scheduled exam dates saved without SMS notification are excluded from automatic exam reminders. Explicit manual exam SMS remains available through its existing action.

Text.lk balance diagnostics show positive remaining credit alongside a conflicting past expiry reported by the provider. A confirmed low-unit warning still appears at 100 or fewer units, and Refresh status obtains a fresh provider response. Provider acceptance and delivery status remain separate.

### Offline learning-material translation

On Ubuntu, after syncing the updated checkout, run `sudo bash apps/api/translation/setup.sh` once from the project root. The script installs an isolated Python environment, downloads the MIT-licensed M2M100 model, converts it to INT8 and runs a two-language sample. The setup requires internet access and several GB of temporary download/storage space. It keeps the runtime and weights under `/opt/ruwansiri-translation`, outside the application checkout. Add these two lines to the existing `apps/api/.env`:

```dotenv
LEARNING_TRANSLATION_PYTHON=/opt/ruwansiri-translation/venv/bin/python
LEARNING_TRANSLATION_MODEL=/opt/ruwansiri-translation/model
```

Build both workspaces, apply migration 045, and restart the API and web PM2 processes. Only the owner's learning catalog uses this feature. When creating a category, lesson, practical material or mock exam, keep **Automatically generate the other two languages** selected. The original is saved immediately and translations appear as linked drafts while the server processes the job. Review draft text, category, exam questions and answer options before publishing. Existing entries can use **Generate translations** to create missing linked drafts or retry a failed job. Existing manually authored content and linked drafts are never overwritten. If a translated category exists it is used; otherwise select the appropriate category when reviewing the draft. Translate categories before their lessons to preserve grouping. The student portal reads the saved language-specific catalog as before. No paid service, external translation API or admin device model download is required.

### Topic library and student preview

Apply migration 046 to associate the existing imported theory and exam language versions. In **Staff → Learning materials**, each topic appears once with English, Sinhala and Tamil cards and independent publication, edit, preview and delete actions. The library uses the same Lessons, Driving tips, Road signs, Mock exams and custom category names as the learner portal, plus practical materials and category management. Search a title in any language and the complete topic is shown. A missing language can be generated or linked to an existing unlinked version of the same material type. Category selection in the editor determines where the learner sees the material. The student preview works on unsaved edits as well as existing material, using the learner's presentation and an optional narrow view. The preview does not create reading or exam activity. It uses owner-authorized media and server-sanitized HTML.

## Staff OTP and account emails

Configure the SMTP host, port, mailbox and password using the private API environment file. See the deployment guide. Text.lk must also be enabled for staff sign-in. Student and staff credential messages report email and SMS acceptance separately. The student receives the email in their registered learning medium, and staff receive all three languages in one email. Existing owners with no mobile can use `npm run staff:mobile -w @ruwansiri/api -- owner@example.test 0712345678` after migration. Run `node --env-file=apps/api/.env --test apps/api/test/staff-otp.test.cjs` after building the API for local delivery, Redis and disposable MySQL tests. Live HTTP staff access suites require disposable accounts with a saved ID portrait, working SMS and email and prompt for the received OTP in a terminal.

### Individual driving activity (migration 048)

In **Staff → Training**, choose the booked student and a driving lesson topic, start driving, then stop before another driver takes the seat or the instructor transfers the vehicle. Repeat for later turns and complete each student's booking with the score and feedback. For instructors without a smartphone, Front Desk uses **Record from notebook**, enters attendance and adds each separate driving period with its topic and comments. Include only driving performed by that learner. **Student → My lessons → Completed** shows total driving time, individual route and topic breakdowns. Route distance and speed are estimates from recorded WegaGPS fixes within the driving periods. Older attendance-only entries preserve feedback and attendance but cannot establish a personal driving route.

### Portal loading, OTP resend and route playback

Protected portal initialization uses the shared animated Ruwansiri preloader while route, profile-photo, attendance and staff account checks are pending. Staff can resend a verification code after the displayed cooldown without entering their password again. The code expires within five minutes; the password-verified resend window expires after 15 minutes. A successful resend invalidates the earlier code. GPS route reports have play/pause, reverse playback, start/end, forward seek, manual timeline and 1×, 1.5×, 2×, 2.5× and 3× replay speeds. Playback follows recorded sampled fixes and is accelerated for long routes.

### Registration corrections

Apply migration 049. In Learner registrations, open **View student details**. Office staff can submit personal and contact corrections for owner approval. Owners open **Student change approvals** in the branch register to compare and approve or reject requests. Owners can edit directly and may delete unused registrations without linked records.


### Learner register, documents and training reports

Owners and main office can use **All branches** in Learners and choose the registration branch inside a new application. Front desk registration uses the assigned branch. Record a dated written pass to enter L permit, MT and DSR numbers and their optional received dates. Certificate entry opens seven days before a non-cancelled practical trial. Class D Bus and class CE Prime mover each have their own certificate number and receipt date. Use the DMT evidence uploader to attach supporting photos to the saved revision.

After migration 052, staff can set a planned topic on an active practical booking. In **Learning materials**, link each practical material to the exact curriculum topic and vehicle class. A student with a planned topic on their current or next booking sees the matching materials. Issued cards read current data and show the first four payments, recorded exam dates and permit information. Learners download a PDF from Profile, office staff from Learners, and assigned instructors from a booking in Training. The PDF shows reading, mock attempts, official results, completed lessons and comments, and routes and speed metrics when GPS history exists for individual driving periods.

The owner dashboard shows the application's project directory disk usage plus allocated table and index sizes for its database against a 50 GB monitoring budget. The reading refreshes at most every five minutes, and warns at 90%. Shared server services, backups, external logs and caches outside the project directory require separate server monitoring.

### Supplied road-sign reference

Apply migrations 053 and 054. **Theory → Road signs** shows individual redrawn signs, road markings and signals grouped by type. Each card uses a standalone illustration and selectable text in the learner's selected medium. The update preserves lesson IDs, published state and existing mock exam records.

### Student branch and package changes

Open **Learners → View student details → Edit details** or **Users → Student accounts → Edit**. Owners can transfer a registration and change its vehicle classes. Main office can submit those changes for owner approval. Front desk can request changes on its assigned branch. A legacy registration can select the vehicle classes directly. A priced registration uses a replacement training package so the fee and lesson allowance stay in sync. Resolve affected active bookings before moving or changing classes. Transfers preserve the student's registration ID, payment records, DMT history and completed lessons, and clear the old-branch training assignment.

### Branch expenses

Apply migration 056. In **Staff → Expenses**, owners, main office and front desk can record an expense against a branch cash or bank account. Owners set up these accounts in **Finance**. Use the vehicle selector for fuel, maintenance, repairs, parking, tolls and other vehicle expenses. Capture a receipt photo or upload an image before saving. New fuel logs and paid maintenance completions in Fleet also require evidence. Reports, reconciliation and receipt review are available to owners in Finance.
