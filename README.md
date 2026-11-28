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

`GET /api/v1/health/live` checks the API process. `GET /api/v1/health/ready` checks MySQL and Redis and returns HTTP 503 when an infrastructure dependency is unavailable. The home page shows these checks and opens a WebSocket connection to the infrastructure namespace. Run `npm run check` for lint, type checks and builds.

To stop local services while retaining MySQL data, run `docker compose --env-file infra/.env -f infra/compose.yaml down`.
