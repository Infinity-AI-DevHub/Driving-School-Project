# Architecture

## Foundation

Use a TypeScript npm workspace. Next.js owns rendering and interaction. NestJS is the authority for validation, access policy and business writes. MySQL 8.4 stores durable records through the mysql2 pool. Socket.IO over WebSocket carries live updates and Redis distributes events across API instances. The initial implementation exposes process and dependency health plus a payload-free infrastructure socket. The Redis adapter is required at startup. After startup, readiness fails if either data service becomes unavailable, while the liveness route can still respond. See [NestJS WebSocket adapters](https://docs.nestjs.com/websockets/adapter).

Deploy the web and API behind a TLS reverse proxy with WebSocket upgrade support. Prefer a shared origin in production and route the API and Socket.IO paths to NestJS. Scale the API horizontally once there is load evidence. Manage production databases, secrets, backups, monitoring and incident access independently of the local Compose setup.

## Domain design

Build a modular monolith. Give identity, branches, learners and documents, scheduling, exams, training, fleet, communications, payments, payroll and accounting their own Nest modules when implemented. Controllers and gateways adapt requests. Application services coordinate use cases and transaction boundaries. Repositories own SQL and provider adapters own external protocols. Modules expose operations through explicit interfaces. Add versioned SQL migrations and a migration runner with the first domain schema. Review indexes, foreign keys and rollback implications with each migration.

Use one learner journey with dated stage changes, a responsible role and next actions. Separate training completion, exam outcomes and licence issuance. Preserve the originating branch on transactions after learner transfers. Enforce booking overlap protection for all three resources in a transaction, including shared resources across branches. Store instants in UTC and present schedules in Asia/Colombo. Persist money in fixed-precision decimals and keep financial postings auditable. Preserve historical rates and prevent duplicate settlements and postings with explicit business keys and idempotency.

## Realtime and background jobs

Keep HTTP and MySQL authoritative. After committing a domain change, use a transactional outbox for events that must survive restarts. Use workers for provider delivery, reminders and telemetry processing when those features land. Consumers must tolerate retries and duplicates. Redis Pub/Sub transports ephemeral broadcasts and clients refetch authoritative state on reconnection. Use WebSocket-only transport to avoid polling affinity requirements.

For domain sockets, authenticate the handshake and authorize every subscription, room join and inbound action. Derive branch and lesson scope on the server, expire lesson access at the scheduled boundary and revoke access on assignment or permission changes. Version event payloads and send only fields needed by each audience. Apply connection limits and backpressure before enabling high-rate telemetry. Keep WegaGPS provider credentials and raw telemetry server-side.
