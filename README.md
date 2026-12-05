# Ruwansiri Driving School Platform

A multi-branch driving school platform for managing enquiries, learner registration, training, examinations, licence completion, fleet use and finance.

## Workspace

- `apps/web` contains the Next.js App Router frontend.
- `apps/api` contains the NestJS HTTP API and Socket.IO gateway.
- `infra` contains local MySQL and Redis services.
- [Project scope](docs/SCOPE.md) records the source proposals, open decisions and delivery milestones.
- [Architecture](ARCHITECTURE.md), [security](docs/SECURITY.md) and [progress](PROGRESS.md) guide implementation.
- [Agent instructions](AGENTS.md) apply across the workspace.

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

## Learner interface preview

Run `npm run dev -w @ruwansiri/web` and open http://localhost:3000. The frontend can run on its own for this preview.

The home dashboard links to lessons, theory, progress and profile. The lesson agenda, quiz, notification, documents and payment summary use fictional sample data. The quiz and notification interactions are session-local UI state. Learner identity, bookings, file access, payments and provider data will be connected through authorized API features.

Staff can open the branch registration workspace from the staff portal. The student-facing portal still uses fictional examples.

## Staff accounts

With the local services and example environment files configured, build the API and run the migrations:

```sh
npm run build -w @ruwansiri/api
npm run db:migrate -w @ruwansiri/api
```

Initialize the first owner from a trusted terminal. Replace the example email and name. The password is read from standard input and must have 15–128 characters.

```sh
printf 'Initial owner password: ' >&2
IFS= read -rs staff_setup_password
printf '\n' >&2
printf '%s\n' "$staff_setup_password" | npm run staff:owner -w @ruwansiri/api -- owner@example.test 'School Owner'
unset staff_setup_password
```

The terminal commands above use Bash or Zsh. The setup command rejects a repeat after an owner exists. Start the apps with `npm run dev`, open http://localhost:3000/login and sign in as owner. Create branches before assigning instructor, front-desk officer or main office accounts. An owner has access to all branches. Other accounts can view their assigned branches. Use fictional accounts for local testing.

Account password change/reset and deactivation are pending, along with signed application uploads and learner activation. Production needs HTTPS and the web and API under the same site for session cookies. Keep the migration and owner initialization commands restricted to trusted operators.

To run the staff access integration tests against a disposable local database, create a one-branch instructor fixture and set `STAFF_TEST_EMAIL`, `STAFF_TEST_PASSWORD` and `STAFF_TEST_BRANCH`. Run `npm run test:staff -w @ruwansiri/api`. Optional `STAFF_TEST_API` and `STAFF_TEST_WEB_ORIGIN` override the local defaults.

## Branch registrations and student cards

Apply the migrations before using `/office/registration`. From `/staff`, front-desk officers and owners can choose an accessible branch, open a new application, and save it. MySQL assigns a reference such as `RS-000001`. Use **Issue student card** on a saved registration to record the issuance and open the printable card. Main office employees can review registration summaries and issued cards and manage DMT records for their assigned branches. Owners can manage DMT records in any branch.

The form records that the learner signed the paper declaration. Uploads, deposits and external DMT submissions remain pending. Students can view their own issued card in the signed-in portal. The printable card follows the photographed form. It prefills the membership number, registration date, name, address, phone, NIC and requested vehicle classes. The card fills its written and practical test slots, SM/MT reference and retest date from the latest DMT record. Payment and signature lines are for manual completion.

To run the registration integration tests against a disposable local database, create a front-desk account assigned to one branch and a main office account with access to the same branch. Set `REGISTRATION_TEST_FRONT_DESK` and `REGISTRATION_TEST_MAIN_OFFICE` to their emails and `REGISTRATION_TEST_PASSWORD` to their common fixture password. Run `npm run test:registration -w @ruwansiri/api`. Optional `REGISTRATION_TEST_API` and `STAFF_TEST_WEB_ORIGIN` override the local defaults. This test creates a fictional registration and issues its card.

### DMT exam records

From a learner’s row in the branch register, select **DMT record** to enter the SM/MT reference, learner’s permit received date, written and practical attempts and their outcomes, and the next retest date. Save the record and reopen the issued card to print the updated dates. The card has three date slots for each exam type and omits cancelled attempts. The DMT editor retains the full list. Staff enter these records manually.

## SMS and payment gateway settings

SMS defaults to disabled. To enable Text.lk, set `SMS_PROVIDER=textlk`, `TEXTLK_API_TOKEN` to the real token, and `TEXTLK_SENDER_ID` to an approved sender ID in the API's private environment. Restart the API after applying migrations. The placeholder token cannot enable sending. The backend uses the [Text.lk v3 Bearer-token API](https://text.lk/docs/send-sms/).

Main office staff and owners can open a learner’s **DMT record**, select a saved future or same-day exam or retest, and confirm **Send exam SMS**. The application sends to the learner’s registered Sri Lankan mobile. It records provider acceptance separately from delivery and submits each learner, exam type and date once. For a rejected or uncertain result, review the Text.lk dashboard before contacting the learner. Saving exam dates alone sends no SMS.

Run `npm run build -w @ruwansiri/api` and `npm run test:sms -w @ruwansiri/api` to verify the adapter with intercepted requests. Run the registration suite with SMS disabled against a disposable local database.

`PAYMENT_PROVIDER=disabled` is the payment integration placeholder. The API reports online checkout as unavailable. Provider credentials, checkout creation and webhook processing will be configured once the payment gateway is selected.

## Shared sign-in and student portal

Open `/login` for all accounts. Staff sign in with their email and land at `/staff`. Students use their registered mobile number and land at `/student` in the designed learner portal. The student can view their own enrolment, written and practical exam records, licence progress and issued digital student card. The sample dashboard at `/` remains available separately. Instructor allocation, confirmed practical scheduling, online payments and production activation are pending.

For local testing, register a fictional learner using a `.example` email and a Sri Lankan mobile format, and note the numeric part of the registration reference without leading zeroes. Build the API and apply migrations. Pipe a password of 15–128 characters to `npm run student:test-account -w @ruwansiri/api -- <registration-id>` from a trusted terminal. The command requires a loopback web origin. Sign in using the registered mobile number without its leading zero. To run the integration test, set `STUDENT_TEST_MOBILE`, `STUDENT_TEST_PASSWORD` and `STUDENT_TEST_REFERENCE`, then run `npm run test:student -w @ruwansiri/api`.

## Fleet

Open **Staff portal → Open fleet** to register vehicles, schedule maintenance or repairs, and log fuel against a vehicle. Maintenance jobs can be marked in service, completed or cancelled. The fleet view shows the highest recorded odometer, service due dates and per-vehicle fuel totals. Fleet maintenance and fuel entries support receipt references. Vehicle handover expenses support receipt images. Charging entries and WegaGPS integration remain pending.

Owners can manage all branches. Front desk can manage assigned branches, and main office can review assigned branches. Apply migrations before opening the fleet workspace. To test against a disposable database, set `FLEET_TEST_FRONT_DESK` and `FLEET_TEST_MAIN_OFFICE` to test account emails and `FLEET_TEST_PASSWORD` to their shared fixture password. Run `npm run test:fleet -w @ruwansiri/api`. Optional `FLEET_TEST_API` and `STAFF_TEST_WEB_ORIGIN` override local defaults. The test creates fleet records.

## Training pricing

Apply migration 007 to load the June 2026 catalogue. Open **Staff → Pricing** to review the training packages, vehicle classes and separate hourly rates. The owner is the pricing administrator and can add or edit records and mark them inactive. Front-desk staff select a package during registration and check the discount box only when the learner requests the listed discount. The server calculates the quote, stores a copy with the registration and rejects stale package revisions.

Hourly rates are available for reference. Hourly booking, payment collection and charging remain pending. New fleet vehicles use active class codes from the same catalogue.

## Theory learning and exam practice

Apply migration 008. Select Sinhala, English or Tamil as the theory medium on the trainee application. Existing registrations without a saved medium use English. A learner opens Theory after sign-in and sees eight short theory modules, four driving instruction modules, six road-sign reference groups and five original mock papers in their medium. Each paper is a different 40-question selection from a shared 48-question bank, with a 60-minute limit and a 30/40 practice pass mark. Answers are saved while the exam runs. After submission or expiry, review shows the score and correct answers for mistakes or omissions.

From the branch register, **Learning progress** shows read status, estimated active reading time, practice attempts and lesson requests. A recorded written failure or absence pauses practice until the office records a later written sitting. Once the office has recorded a written pass, protected theory access closes permanently. The student portal then opens My lessons for practical booking. Historical preferred-date requests remain in the learning progress report.

The driving instructions use original short summaries based on the [Perera Driving School tutorials](https://pereradrivingschool.lk/tutorials-english/). The supplied WebP road-sign library lives in `apps/web/public/road-signs/library` and references the [Sri Lanka road signs article](https://en.wikipedia.org/wiki/Road_signs_in_Sri_Lanka), with file-level attribution at `/road-signs/credits.html`.

Research references: [OpenExamPrep light-vehicle written practice](https://open-exam-prep.com/practice/lk-dmt-light-vehicle-written), [Kiruba Learners exam-paper index](https://kirubalearners.com/driving-licence-exam-papers-tamil-sinhala-english/) and [DMT new licence process](https://dmt.gov.lk/index.php?Itemid=164&id=48&lang=en&option=com_content&view=article). The in-app lessons and questions were authored for this project. Run `npm run build -w @ruwansiri/api` and `npm run test:learning -w @ruwansiri/api` to verify catalogue coverage.

## Practical training

Apply migration 009. Open **Staff → Training** or use the **Training** link on a learner’s registration. Office staff select a branch instructor and a matching vehicle for each purchased class. Record extra lessons only after receiving payment, with the amount and receipt reference. Instructors or the branch office publish one-hour slots in Sri Lanka time and can withdraw open slots.

After a confirmed written pass, students sign in and open **My lessons**. They can book available times within the allowance from their registration package and any paid extras. At the branch, the student opens their **digital student ID** from My Lessons or Profile. The instructor scans the same QR from the matching booking at the start and end of the session, then submits the practised skills, score out of 100 and optional comments. Students see the saved feedback in My lessons. Camera scanning uses [ZXing Browser](https://github.com/zxing-js/browser). Allow camera access and use HTTPS outside local development.

A local practical test student can be provisioned using the same fictional-account setup as the theory test student, with a package-backed application, an office-recorded written pass, instructor and vehicle assignments, and published slots.

Run `npm run test:training -w @ruwansiri/api` after building the API. Set `TRAINING_TEST_DATABASE_URL` to a local MySQL test connection with permission to create and drop a temporary schema.

In **My Lessons → Dashboard lights**, students with a confirmed written pass can browse the supplied dashboard illustrations by category or search across the guide. The first version uses short English explanations. The vehicle handbook is the reference for a specific model. Critical warning guidance was cross-checked against the [Ford owner’s manual](https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/CG3964en-202307-20231024102400.pdf#page=141).

## Vehicle handover

Apply migrations 010 and 013. In **Staff → Vehicle handover**, an instructor selects an eligible branch vehicle, chooses a purpose and links a booked learner for teaching or enters notes for other trips. Request checkout opens the driver’s digital ID automatically. Authorized office staff scan the ID to release the keys and scan it again on return. Record vehicle expenses against the handover with an attached receipt image, taken on a phone or selected from the device. Production browser scanning requires HTTPS.

## Digital IDs

Apply migration 011. Students can open **Digital student ID** from Profile or My Lessons. All staff roles have **Digital ID** in the staff header. The same QR is available on every sign-in. Scans are verified against the selected booking or vehicle handover before the operation is accepted.

On the first sign-in without a saved profile portrait, staff and students open the front camera, capture a frame and confirm it for their digital ID. Existing accounts complete setup on their next sign-in. Camera permission and HTTPS are needed on production devices. [Browser camera access](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

Apply migration 014 for instructor titles. Owners can choose **Assistant Instructor**, **Instructor**, or **Senior Instructor** when creating an instructor account, and update the title in the staff directory. All three use the instructor access level. Their digital IDs show the title and its colour scheme.

Owners can open **Staff → Users** to search and edit staff or student accounts. Staff edits include access role and assigned branches. Student edits include names, email and sign-in mobile.

The staff overview uses live branch counts. The owner can filter by branch and select a 7-, 30- or 90-day activity window. Select a chart period to inspect its total or a branch bar to filter the dashboard. Workspaces and branch and staff administration remain available below the charts.
