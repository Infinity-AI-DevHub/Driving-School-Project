# Deploy Ruwansiri on Ubuntu with aaPanel

Target: `https://app.ruwansiri.com`. Project directory: `/www/wwwroot/ruwansiri`. MySQL database and username: `ruwansiri`. These instructions assume a fresh Ubuntu VPS deployment with Nginx, aaPanel, MySQL and Redis on the same server. Use Node.js 24.x. The migrations have been verified with MySQL and MariaDB 10.11; the VPS reports MariaDB 10.11.10. The commands below use Bash. Substitute your VPS address and actual owner email wherever indicated.

Use three distinct contexts throughout the guide:

- **Ubuntu administrator terminal** — your existing VPS SSH account with sudo (or root).
- **Application terminal** — the dedicated `ruwansiri` Linux account, which owns the source, Node.js and PM2 processes.
- **Mac terminal** — the development machine, used to transfer the current source.

The supplied VPS listener snapshot showed ports 3600 and 4600 free, MariaDB listening on 3306, and Redis listening on loopback port 6379. Recheck the two application ports before starting PM2 with `sudo ss -ltnp '( sport = :3600 or sport = :4600 )'`.

If aaPanel is already installed, continue from step 1. Keep the existing aaPanel-managed Nginx, MySQL and Redis installation. The recommended public entry point is Nginx on ports 80/443, forwarding to the two private application ports 3600/4600.

## 1. DNS and aaPanel

At your domain's DNS provider, create an A record named `app` pointing to the VPS public IPv4 address. Add an AAAA record only if IPv6 is configured. If using Cloudflare, use DNS-only during certificate issuance; when enabling its proxy later, select Full (strict) SSL.

In aaPanel's App Store, install Nginx, MySQL and Redis. Use the Ubuntu terminal commands in the next section to install Node.js 24 and PM2 under the application account. Check the database version with `mysql --version`. Keep the database and Redis on loopback; expose only the necessary HTTP/HTTPS and restricted SSH/panel access in the firewall.

## 2. Prepare Ubuntu, install Node.js and upload the project

Use a non-root Linux application account, for example `ruwansiri`, with the existing project directory `/www/wwwroot/ruwansiri`. If the Linux account and directory already exist, skip their creation. The project contains private configuration and backend source, so the aaPanel site must proxy requests to the application processes without serving this directory as static files:

```bash
cat /etc/os-release
free -h
df -h /
sudo apt update
sudo apt install -y curl ca-certificates git rsync build-essential nano
sudo adduser ruwansiri
sudo install -d -o ruwansiri -g ruwansiri -m 750 /www/wwwroot/ruwansiri
```

Install Node.js and PM2 as the application user. From the Ubuntu administrator terminal, enter the application account:

```bash
sudo -iu ruwansiri
curl -fsSLo "$HOME/nvm-install.sh" https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.8/install.sh
bash "$HOME/nvm-install.sh"
export NVM_DIR="$HOME/.nvm"
. "$NVM_DIR/nvm.sh"
nvm install 24
nvm alias default 24
npm install -g pm2
node -v
npm -v
pm2 -v
```

If a new SSH session does not load Node automatically, source `~/.nvm/nvm.sh` again. The supported Ubuntu release and architecture must be compatible with the official Node.js 24 binary. See the [NVM installation documentation](https://github.com/nvm-sh/nvm). Ubuntu uses systemd, and the PM2 startup command in section 6 will detect it automatically.

From the Mac, transfer the current source, including uncommitted changes and new migrations. Replace `VPS_IP` with the server address. This example requires SSH login as the application account and `rsync` on both machines. If SSH access for the application account is unavailable, use aaPanel Files or SFTP to upload the same files through your existing VPS administrator account. Set the ownership of the uploaded project directory with `sudo chown -R ruwansiri:ruwansiri /www/wwwroot/ruwansiri`.

```bash
cd /Users/thinuladamsith/Desktop/learners-project
rsync -av --exclude='node_modules/' --exclude='.next/' --exclude='dist/' \
  --exclude='*.tsbuildinfo' --include='.env.production.example' --exclude='.env' --exclude='.env.*' \
  --exclude='.DS_Store' --exclude='next-env.d.ts' \
  apps package.json package-lock.json eslint.config.mjs ecosystem.config.cjs .nvmrc \
  ruwansiri@VPS_IP:/www/wwwroot/ruwansiri/
```

If the repository is already cloned on the VPS, synchronize the updated `ecosystem.config.cjs`, production environment examples, and API configuration from the current checkout before continuing. The deployment must contain `apps/api/migrations` (through 044 at the time of writing), `apps/api/scripts`, `apps/web/public`, the application source and root package lock. Local credentials, development database dumps, fixture accounts and generated builds stay on the development machine. Verify the uploaded project from the application terminal:

```bash
cd /www/wwwroot/ruwansiri
ls package.json package-lock.json apps/api/package.json apps/web/package.json
ls apps/api/migrations | tail
```

Build on Linux so native Node packages are installed for the server architecture.

## 3. Create a fresh MySQL database and configure Redis

In aaPanel **Databases**, use the existing `ruwansiri` database and `ruwansiri` MySQL user. Enter the actual password in the API environment in section 4. If the database has not been initialized, confirm it is empty before running the migrations. Restrict the user's host to local access and give it privileges on the `ruwansiri` database only, including the schema operations needed for migrations. Verify TCP access locally. Choose UTF-8 (`utf8mb4`). The VPS uses MariaDB 10.11.10. The corrected migration runner uses the database's utf8mb4 collation for the finance views, and the generated tracker and attendance IDs use explicit trimming to avoid MariaDB padding-mode errors. All 43 migrations and owner initialization passed on isolated MariaDB 10.11.19 and local MySQL schemas. Use the existing `ruwansiri` database and its current migration history; do not recreate it when resuming a failed migration.

```bash
mysql -h 127.0.0.1 -P 3306 -u ruwansiri -p ruwansiri -e 'SELECT 1; SELECT VERSION(); SELECT @@collation_database;'
redis-cli -h 127.0.0.1 -p 6379 ping
```

The database should return `1`, its version and an `utf8mb4_*` collation; Redis should return `PONG`. If aaPanel installed its service binaries outside your PATH, use its terminal/database tools or the actual `mysql` and `redis-cli` binaries from the installed service directories. An authenticated Redis server can be checked with `redis-cli --askpass -h 127.0.0.1 -p 6379 ping`. Configure Redis authentication in aaPanel, if used, and supply its password through the environment URL. Keep both ports private. The Mac's MAMP port 8889 is specific to local development.

If the server uses an unsupported database engine or cannot provide an utf8mb4 database with `JSON_TABLE` support, MySQL 8.4 is an alternative. Because Docker is already present on the VPS, a separate database can be provisioned on port 3307 if it is still free, without replacing MariaDB. Use the following alternative only for a new deployment, with a fresh database:

```bash
sudo ss -ltnp '( sport = :3307 )'
sudo touch /root/ruwansiri-mysql.env
sudo chmod 600 /root/ruwansiri-mysql.env
sudo nano /root/ruwansiri-mysql.env
```

Enter strong, unique values in that file:

```dotenv
MYSQL_DATABASE=ruwansiri
MYSQL_USER=ruwansiri
MYSQL_PASSWORD=YOUR_DATABASE_PASSWORD
MYSQL_ROOT_PASSWORD=YOUR_SEPARATE_ROOT_PASSWORD
```

```bash
sudo docker run -d --name ruwansiri-mysql --restart unless-stopped   -p 127.0.0.1:3307:3306 --env-file /root/ruwansiri-mysql.env   -v ruwansiri-mysql-data:/var/lib/mysql mysql:8.4
sudo docker logs --tail 30 ruwansiri-mysql
sudo docker exec -it ruwansiri-mysql mysql -u ruwansiri -p ruwansiri -e 'SELECT VERSION();'
```

Use port 3307 and the new database user's password in `DATABASE_URL` when selecting this alternative. Wait for MySQL initialization to finish before connecting. Keep the persistent volume in your backup and restore strategy.


## 4. Production environment

SSH as `ruwansiri` (or `sudo -iu ruwansiri`). Work in `/www/wwwroot/ruwansiri`. Create `apps/api/.env` and `apps/web/.env.production.local` with an editor, restricting the permissions to the application account.

```bash
cd /www/wwwroot/ruwansiri
umask 077
cp -n apps/api/.env.production.example apps/api/.env
cp -n apps/web/.env.production.example apps/web/.env.production.local
chmod 600 apps/api/.env apps/web/.env.production.local
nano apps/api/.env
```

`apps/api/.env` (replace `DB_PASSWORD_URL_ENCODED` and adjust actual service ports):

```dotenv
HOST=127.0.0.1
PORT=4600
WEB_ORIGIN=https://app.ruwansiri.com
STUDENT_LOGIN_URL=https://app.ruwansiri.com/login
DATABASE_URL=mysql://ruwansiri:DB_PASSWORD_URL_ENCODED@127.0.0.1:3306/ruwansiri
REDIS_URL=redis://127.0.0.1:6379
DEMO_LOGIN_ENABLED=false
SMS_PROVIDER=disabled
SMS_AUTOMATION_ENABLED=false
DMT_AUTO_REMINDERS=false
SMS_FLEET_ALERTS_ENABLED=false
WEGAGPS_ENABLED=false
PAYMENT_PROVIDER=disabled
```

If Redis requires a password, use `redis://:REDIS_PASSWORD_URL_ENCODED@127.0.0.1:6379`. URL-encode passwords containing reserved URL characters; for example `@` becomes `%40`. Keep the `WEB_ORIGIN` without a trailing slash because the application validates the exact origin.

Save the API file in Nano with Ctrl+O, Enter, Ctrl+X. Next open `nano apps/web/.env.production.local`, enter the following values and save.

```dotenv
NEXT_PUBLIC_API_ORIGIN=https://app.ruwansiri.com
NEXT_PUBLIC_DEMO_LOGIN_ENABLED=false
```

The public API origin is compiled into the frontend. Rebuild the web application whenever it changes. Both applications will share the HTTPS domain, which also allows secure session cookies, camera and QR workflows and browser geolocation.

## 5. Install, migrate and create only the first administrator

```bash
cd /www/wwwroot/ruwansiri
npm ci --include=dev
NODE_ENV=production npm run build -w @ruwansiri/api
NODE_ENV=production npm run build -w @ruwansiri/web
NODE_ENV=production npm run db:migrate -w @ruwansiri/api
```

The commands build each workspace separately. For a small VPS, ensure the database and other processes have sufficient free memory during the build. If Linux kills the build for lack of memory, provision swap or build on a compatible Linux system. Keep the build dependencies until subsequent builds are complete.

If migration 022 previously failed with MariaDB error 1901, transfer the corrected files `apps/api/migrations/022_wegagps.sql`, `apps/api/migrations/029_employee_attendance.sql` and `apps/api/src/staff/setup.ts`, rebuild the API, and rerun the migration command. Previously recorded migrations are skipped. A migration failure reports its filename and database error without printing the SQL or connection URL.

Run the initial owner command once. Use a real owner email and choose a 15–128 character password. The password is read silently and is absent from the shell command history.

```bash
read -r -p 'Owner email: ' staff_setup_email
read -r -p 'Owner mobile (07xxxxxxxx): ' staff_setup_mobile
read -r -s -p 'Initial owner password: ' staff_setup_password
printf '\n'
printf '%s\n' "$staff_setup_password" | NODE_ENV=production npm run staff:owner -w @ruwansiri/api -- "$staff_setup_email" 'School Owner' "$staff_setup_mobile"
unset staff_setup_password staff_setup_email staff_setup_mobile
```

Expected output: `Initial owner created`. The owner has administrative rights across all branches. The migration files populate the business catalogues (pricing, learning materials and finance categories). They do not create demo users. Do not run `student:test-account`, `staff:attendance` or integration tests on production. Confirm account counts through aaPanel's database console:

```sql
SELECT role, COUNT(*) AS count FROM staff_accounts GROUP BY role;
SELECT COUNT(*) AS students FROM student_accounts;
SELECT COUNT(*) AS attendance_devices FROM attendance_kiosks;
```

Expected: one owner, zero students and zero attendance devices. If an owner already exists the initialization command rejects a repeat. Create actual branches and staff through the owner portal after login.

## 6. Run both services with PM2

The repository includes `ecosystem.config.cjs`, which starts the API on loopback port 4600 and the frontend on loopback port 3600. It uses the repository directory automatically. Run from the application terminal:

```bash
cd /www/wwwroot/ruwansiri
pm2 start ecosystem.config.cjs
pm2 status
curl -fsS http://127.0.0.1:4600/api/v1/health/ready
curl -I http://127.0.0.1:3600/
pm2 startup
```

Copy the privileged command printed by `pm2 startup` into your Ubuntu administrator terminal. It should configure a systemd service for user `ruwansiri`, using the NVM Node bin path printed by PM2. Then return to the application terminal and run:

```bash
pm2 save
```

From the administrator terminal, check `sudo systemctl status pm2-ruwansiri --no-pager`. This restores the two processes after reboot. Keep one API instance because it runs the provider WebSocket and background reminders. Do not start another copy via aaPanel's process manager.

## 7. Set up the domain proxy and HTTPS

In aaPanel **Website → Proxy Project → Add proxy**, create a Default project for `app.ruwansiri.com` with target `http://127.0.0.1:3600`. Open the project's URL Proxy list and add `/api/v1/` and `/socket.io/` paths pointing to `http://127.0.0.1:4600`. Preserve the full original request path (no URL rewrite or replacement URI). If your aaPanel version uses a static website's Reverse Proxy feature, the same routing applies. Use an empty public document root separate from `/www/wwwroot/ruwansiri` when creating that site; all application requests must use the proxy locations. Remove default static-file locations that could expose backend files or conflict with the proxy. Verify the generated Nginx configuration using these equivalent location blocks. Edit the existing locations using aaPanel configuration controls; avoid creating duplicate locations.

```nginx
location / {
    proxy_pass http://127.0.0.1:3600;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_cache off;
}
location ^~ /api/v1/ {
    client_max_body_size 12m;
    proxy_pass http://127.0.0.1:4600;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 120s;
    proxy_cache off;
}
location ^~ /socket.io/ {
    proxy_pass http://127.0.0.1:4600;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 120s;
    proxy_cache off;
}
location = /api/v1/health/ready { deny all; }
location = /api/v1/health/live { deny all; }
location = /system { deny all; }
```

The exact health locations keep infrastructure diagnostics internal. Verify local health using port 4600. Configure the site SSL tab with a Let's Encrypt certificate for `app.ruwansiri.com` after DNS resolves. Enable Force HTTPS, preserve aaPanel's generated certificate/renewal settings, and validate/reload Nginx (aaPanel Nginx panel or `nginx -t` with its installed binary). If using a CDN, bypass caching for `/api/v1/*` and application HTML routes. The aaPanel frontend proxy must also have caching disabled; Next.js hashed `/_next/static/` files can retain immutable browser/CDN caching. If an old page remains after deployment, compare a plain URL with a unique query string and purge or disable the proxy HTML cache if the query string returns the new assets. Enable a suitable login request limit at the edge. The current API counts sign-in attempts by the direct socket address; behind the reverse proxy all clients share its per-audience 20-attempt/minute bucket. A trusted-proxy-aware client-IP implementation is a recommended pre-go-live follow-up for concurrent users; forwarding headers alone does not change that behavior.

## 8. Verify the first login and integrations

```bash
curl -I https://app.ruwansiri.com/
curl -I https://app.ruwansiri.com/login
pm2 status
pm2 logs ruwansiri-api --lines 50 --nostream
pm2 logs ruwansiri-web --lines 50 --nostream
```

The root should redirect to `/login`; the login page should load. Open the portal on a computer and mobile phone and sign in using the owner email and chosen password. Complete the profile-photo camera workflow if prompted. Verify the owner dashboard, branch management, fleet, pricing, learning catalog, HR and finance screens. Check that no demo login is displayed. The first admin can then configure branches, pricing and real users. GPS tracker registration and association should be reviewed before enabling real operations.

Enable Text.lk and WegaGPS only after configuring private production credentials in `apps/api/.env`:

```dotenv
SMS_PROVIDER=textlk
TEXTLK_API_TOKEN=YOUR_REAL_TOKEN
TEXTLK_SENDER_ID=RuwansiriDS
SMS_AUTOMATION_ENABLED=true
DMT_AUTO_REMINDERS=true
SMS_FLEET_ALERTS_ENABLED=false
WEGAGPS_ENABLED=true
WEGAGPS_API_KEY=YOUR_REAL_KEY
```

Use the approved sender ID for your account. Keep SMS automation off until the intended recipients and templates have been reviewed. Restart the API with `pm2 restart ruwansiri-api`; verify SMS balance and GPS connectivity from the owner screens. Avoid running the same production SMS/GPS configuration in the local app simultaneously. Online payments remain disabled pending gateway selection.

For street-level learner address suggestions, import the public Sri Lanka location index using the [README instructions](../README.md#learner-locations). The index is not seeded automatically by migrations. Generating the index on a separate machine and importing its JSONL output keeps the VPS workload small.

## 9. Maintenance and updates

Use aaPanel to schedule encrypted database backups and retain off-server copies. The database includes private uploaded evidence and learning assets. Protect production environment files and back them up separately. Before each release, back up the database and source and schedule a maintenance window. Stop both existing processes in the application terminal before transferring the updated source from the Mac. This avoids serving a partially replaced build or running background jobs during migration.

```bash
pm2 stop ruwansiri-web ruwansiri-api
```

Repeat the source transfer in section 2, then use the application terminal:

```bash
cd /www/wwwroot/ruwansiri
npm ci --include=dev
NODE_ENV=production npm run build -w @ruwansiri/api
NODE_ENV=production npm run build -w @ruwansiri/web
NODE_ENV=production npm run db:migrate -w @ruwansiri/api
pm2 restart ruwansiri-api
curl -fsS http://127.0.0.1:4600/api/v1/health/ready
pm2 restart ruwansiri-web
pm2 save
```

Continue to the next command only after the previous command succeeds. Verify readiness and login. Keep available disk space under review and configure log rotation. If a migration fails, inspect its error and the database state before retrying or restoring a coordinated source/database backup. Do not rerun owner initialization for updates.

## 10. Troubleshooting

| Symptom | Check |
| --- | --- |
| Nginx 502 | `pm2 status`, `pm2 logs --lines 50 --nostream`, local port 3600/4600 connectivity |
| API unavailable | `curl -i http://127.0.0.1:4600/api/v1/health/ready`, MySQL connection, Redis authentication and API environment |
| Login loops or fails | Exact HTTPS `WEB_ORIGIN`, `NEXT_PUBLIC_API_ORIGIN`, browser cookies, Nginx API path, backend logs |
| Upload returns 413 | Nginx `client_max_body_size` on the API location; application upload limits still apply |
| Node or PM2 command missing | Load the application user's `~/.nvm/nvm.sh` and `nvm use 24` |
| Incorrect domain or certificate | Verify DNS, port 80/443, aaPanel SSL certificate and force HTTPS setting |
| Build killed | Check `free -h`, swap and disk space with `df -h` |

To verify the two private port bindings on Ubuntu, use `sudo ss -ltnp` from the administrator terminal. The API and frontend should listen on `127.0.0.1:4600` and `127.0.0.1:3600`, respectively. The public domain redirects to login through Nginx.

Reference: [aaPanel Proxy Project](https://www.aapanel.com/docs/Function/proxy.html), [aaPanel App Store](https://www.aapanel.com/docs/Function/AppStore.html), [PM2 startup](https://pm2.keymetrics.io/docs/usage/startup/).

These instructions were checked against the repository configuration and the public aaPanel/PM2 documentation. The VPS environment and public certificate have yet to be tested.

## Staff OTP and branded email setup

Before deploying migration 047, set these values in `/www/wwwroot/ruwansiri/apps/api/.env`. Use the actual mailbox password privately.

```dotenv
STAFF_OTP_SMTP_HOST=mail.ruwansiri.com
STAFF_OTP_SMTP_PORT=465
STAFF_OTP_SMTP_USER=noreply@ruwansiri.com
STAFF_OTP_SMTP_PASSWORD=YOUR_MAILBOX_PASSWORD
```

Keep Text.lk enabled with the approved sender and valid token. Verify the mail host is reachable on port 465 from the VPS; if the mailbox requires STARTTLS instead use port 587. Keep the API environment file private.

For an existing installation, build the API, migrate the database, and register the existing owner's mobile before restarting the API if it is missing. Migration 047 revokes old staff sessions. The owner bootstrap command only fills a missing mobile on an existing owner account.

```bash
cd /www/wwwroot/ruwansiri
npm install
NODE_ENV=production npm run build -w @ruwansiri/api
NODE_ENV=production npm run build -w @ruwansiri/web
NODE_ENV=production npm run db:migrate -w @ruwansiri/api
# If the existing owner's mobile is missing, substitute the real owner email and number.
NODE_ENV=production npm run staff:mobile -w @ruwansiri/api -- owner@example.test 0712345678
pm2 restart ruwansiri-api
pm2 restart ruwansiri-web
```

Sign in as the owner, verify the OTP arrives by both channels, and add missing staff phone numbers in Users before those accounts attempt sign-in. Create a consenting test staff account to check first-password replacement, a fresh OTP, photo setup and attendance. Confirm both SMS and mail on a test student registration in each medium. A provider-accepted response does not confirm inbox receipt.
