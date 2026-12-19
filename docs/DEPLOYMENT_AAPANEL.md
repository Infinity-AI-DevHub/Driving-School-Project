# Deploy Ruwansiri on aaPanel

Target: `https://app.ruwansiri.com`. These instructions assume a fresh Linux VPS deployment with Nginx, aaPanel, MySQL and Redis on the same server. Use Node.js 24.x and MySQL 8.4 (the version used in the project's local infrastructure). The commands below use Bash. Substitute your VPS address and actual owner email wherever indicated.

## 1. DNS and aaPanel

At your domain's DNS provider, create an A record named `app` pointing to the VPS public IPv4 address. Add an AAAA record only if IPv6 is configured. If using Cloudflare, use DNS-only during certificate issuance; when enabling its proxy later, select Full (strict) SSL.

In aaPanel's App Store, install Nginx, MySQL and Redis. Install Node.js 24 through the Node version manager or your Linux Node installation, and ensure that `node`, `npm` and `pm2` will be available to the application account. Check versions with `node -v`, `npm -v` and `mysql --version`. Install PM2 using `npm install -g pm2` with the appropriate permissions for your Node installation. Keep the database and Redis on loopback; expose only the necessary HTTP/HTTPS and restricted SSH/panel access in the firewall.

## 2. Upload the project

Create a non-root application account on the VPS, for example `ruwansiri`, and an application directory outside the public website root:

```bash
sudo adduser ruwansiri
sudo install -d -o ruwansiri -g ruwansiri -m 750 /opt/ruwansiri
```

From the Mac, transfer the current source, including uncommitted changes and new migrations. Replace `VPS_IP` with the server address. This example requires SSH login as the application account and `rsync` on both machines. Alternatively upload the same source directories with aaPanel Files/SFTP and assign ownership to the application account afterwards.

```bash
cd /Users/thinuladamsith/Desktop/learners-project
rsync -av --exclude='node_modules/' --exclude='.next/' --exclude='dist/' \
  --exclude='*.tsbuildinfo' --exclude='.env' --exclude='.env.*' \
  --exclude='.DS_Store' --exclude='next-env.d.ts' \
  apps package.json package-lock.json eslint.config.mjs .nvmrc \
  ruwansiri@VPS_IP:/opt/ruwansiri/
```

The deployment must contain `apps/api/migrations` (through 043 at the time of writing), `apps/api/scripts`, `apps/web/public`, the application source and root package lock. Local credentials, development database dumps, fixture accounts and generated builds stay on the development machine. Build on Linux so native Node packages are installed for the server architecture.

## 3. Create a fresh MySQL database and configure Redis

In aaPanel **Databases**, create `ruwansiri` with a dedicated database user, for example `ruwansiri_app`, and a strong unique password. Restrict the user's host to local access and give it privileges on the `ruwansiri` database only, including the schema operations needed for migrations. Verify TCP access locally. Choose UTF-8 (`utf8mb4`).

```bash
mysql -h 127.0.0.1 -P 3306 -u ruwansiri_app -p ruwansiri -e 'SELECT 1;'
redis-cli -h 127.0.0.1 -p 6379 ping
```

Expected results are `1` and `PONG`. Configure Redis authentication in aaPanel, if used, and supply its password through the environment URL. Keep both ports private. The Mac's MAMP port 8889 is specific to local development.

## 4. Production environment

SSH as `ruwansiri` (or `sudo -iu ruwansiri`). Work in `/opt/ruwansiri`. Create `apps/api/.env` and `apps/web/.env.production.local` with an editor, restricting the permissions to the application account.

```bash
cd /opt/ruwansiri
umask 077
touch apps/api/.env apps/web/.env.production.local
chmod 600 apps/api/.env apps/web/.env.production.local
```

`apps/api/.env` (replace `DB_PASSWORD_URL_ENCODED` and adjust actual service ports):

```dotenv
HOST=127.0.0.1
PORT=3001
WEB_ORIGIN=https://app.ruwansiri.com
STUDENT_LOGIN_URL=https://app.ruwansiri.com/login
DATABASE_URL=mysql://ruwansiri_app:DB_PASSWORD_URL_ENCODED@127.0.0.1:3306/ruwansiri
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

`apps/web/.env.production.local`:

```dotenv
NEXT_PUBLIC_API_ORIGIN=https://app.ruwansiri.com
NEXT_PUBLIC_DEMO_LOGIN_ENABLED=false
```

The public API origin is compiled into the frontend. Rebuild the web application whenever it changes. Both applications will share the HTTPS domain, which also allows secure session cookies, camera and QR workflows and browser geolocation.

## 5. Install, migrate and create only the first administrator

```bash
cd /opt/ruwansiri
npm ci --include=dev
npm run build
npm run db:migrate -w @ruwansiri/api
```

For a small VPS, build one workspace at a time (`npm run build -w @ruwansiri/api` then `npm run build -w @ruwansiri/web`) and check available disk space and memory. If Linux kills the build for lack of memory, provision swap or build on a compatible Linux system. Keep the build dependencies until subsequent builds are complete.

Run the initial owner command once. Use a real owner email and choose a 15–128 character password. The password is read silently and is absent from the shell command history.

```bash
printf 'Initial owner password: ' >&2
IFS= read -rs staff_setup_password
printf '\n' >&2
printf '%s\n' "$staff_setup_password" | npm run staff:owner -w @ruwansiri/api -- 'OWNER_EMAIL' 'School Owner'
unset staff_setup_password
```

Expected output: `Initial owner created`. The owner has administrative rights across all branches. The migration files populate the business catalogues (pricing, learning materials and finance categories). They do not create demo users. Do not run `student:test-account`, `staff:attendance` or integration tests on production. Confirm account counts through aaPanel's database console:

```sql
SELECT role, COUNT(*) AS count FROM staff_accounts GROUP BY role;
SELECT COUNT(*) AS students FROM student_accounts;
SELECT COUNT(*) AS attendance_devices FROM attendance_kiosks;
```

Expected: one owner, zero students and zero attendance devices. If an owner already exists the initialization command rejects a repeat. Create actual branches and staff through the owner portal after login.

## 6. Run both services with PM2

As the `ruwansiri` account, create `/opt/ruwansiri/ecosystem.config.cjs`:

```javascript
module.exports = {
  apps: [
    {
      name: 'ruwansiri-api',
      cwd: '/opt/ruwansiri/apps/api',
      script: 'dist/main.js',
      node_args: '--env-file=.env',
      instances: 1,
      exec_mode: 'fork',
      env: { NODE_ENV: 'production' },
      time: true
    },
    {
      name: 'ruwansiri-web',
      cwd: '/opt/ruwansiri/apps/web',
      script: 'npm',
      args: 'run start -- --hostname 127.0.0.1 --port 3000',
      instances: 1,
      exec_mode: 'fork',
      env: { NODE_ENV: 'production' },
      time: true
    }
  ]
};
```

```bash
cd /opt/ruwansiri
pm2 start ecosystem.config.cjs
pm2 status
curl -fsS http://127.0.0.1:3001/api/v1/health/ready
curl -I http://127.0.0.1:3000/
pm2 startup
```

Run the exact privileged startup command printed by PM2, then return to the application account and run `pm2 save`. This restores the two processes after reboot. Keep one API instance because it runs the provider WebSocket and background reminders. Do not start another copy via aaPanel's process manager.

## 7. Set up the domain proxy and HTTPS

In aaPanel **Website → Proxy Project → Add proxy**, create a Default project for `app.ruwansiri.com` with target `http://127.0.0.1:3000`. Open the project's URL Proxy list and add `/api/v1/` and `/socket.io/` paths pointing to `http://127.0.0.1:3001`. Preserve the full original request path (no URL rewrite or replacement URI). If your aaPanel version uses a static website's Reverse Proxy feature, the same routing applies. Verify the generated Nginx configuration using these equivalent location blocks. Edit the existing locations using aaPanel configuration controls; avoid creating duplicate locations.

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
}
location ^~ /api/v1/ {
    client_max_body_size 12m;
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 120s;
    proxy_cache off;
}
location ^~ /socket.io/ {
    proxy_pass http://127.0.0.1:3001;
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

The exact health locations keep infrastructure diagnostics internal. Verify local health using port 3001. Configure the site SSL tab with a Let's Encrypt certificate for `app.ruwansiri.com` after DNS resolves. Enable Force HTTPS, preserve aaPanel's generated certificate/renewal settings, and validate/reload Nginx (aaPanel Nginx panel or `nginx -t` with its installed binary). If using a CDN, bypass caching for `/api/v1/*` and authenticated HTML. Enable a suitable login request limit at the edge. The current API counts sign-in attempts by the direct socket address; behind the reverse proxy all clients share its per-audience 20-attempt/minute bucket. A trusted-proxy-aware client-IP implementation is a recommended pre-go-live follow-up for concurrent users; forwarding headers alone does not change that behavior.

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

Use aaPanel to schedule encrypted database backups and retain off-server copies. The database includes private uploaded evidence and learning assets. Protect production environment files and back them up separately. Before each release, back up the database, transfer the updated source, rebuild on Linux, stop the application during migrations as appropriate, run `npm run db:migrate -w @ruwansiri/api`, and restart both PM2 applications. Verify readiness and login. Keep available disk space under review and configure log rotation.

```bash
pm2 restart ruwansiri-api
pm2 restart ruwansiri-web
pm2 save
```

Reference: [aaPanel Proxy Project](https://www.aapanel.com/docs/Function/proxy.html), [aaPanel App Store](https://www.aapanel.com/docs/Function/AppStore.html), [PM2 startup](https://pm2.keymetrics.io/docs/usage/startup/).

These instructions were checked against the repository configuration and the public aaPanel/PM2 documentation. The VPS environment and public certificate have yet to be tested.
