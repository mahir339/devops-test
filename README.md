# DevOps Test Store

A practice system for the DevOps team: a small online-store platform built from independent .NET 10
services and two Angular apps. Your job is to build, test, package, configure and deploy it.
This repository only explains how it works and how it runs on a developer machine.

| Part | Folder | Details |
|---|---|---|
| Backend: gateway, 6 APIs, 1 worker, internal NuGet packages | [`server/`](server/README.md) | Architecture, configuration, secrets, migrations, local run |
| Frontend: store app, admin portal, 2 libraries, E2E tests | [`client/`](client/README.md) | Build order, runtime config, local run, tests |

## At a glance

- **10 deployables:**
  - Backend: gateway, identity, catalog, customer, inventory, order and notification services, plus the notification worker.
  - Frontend: the store app and the admin portal.
- **3 infrastructure dependencies:** PostgreSQL (one database per service), RabbitMQ and Redis.
- **1 internal package feed:** six `DevOpsStore.BuildingBlocks.*` NuGet packages that every service restores.
- **Secrets:**
  - a shared JWT signing key
  - six database connection strings
  - the broker URI
  - the Redis address
  - seed user passwords
- **No committed secrets:** every process refuses to start until its settings are provided.

## Build order

1. `server/building-blocks`: test, then pack to a feed.
2. Each folder under `server/` (they are independent of each other): restore, build, test, publish.
3. `client`: `npm ci`, then build the libraries (`api-client`, then `ui-kit`), then the two apps.

## Run order (local)

1. Start PostgreSQL, RabbitMQ and Redis.
2. Apply database migrations.
3. Start identity, catalog, customer, inventory, order and the notification API, then the notification worker.
4. Start the gateway.
5. Render `config.json` for each app and serve the store app (4200) and the admin portal (4300).

The two READMEs above give the exact commands.

## Ports (local defaults)

| 5000 | 5001 | 5002 | 5003 | 5004 | 5005 | 5006 | 5007 | 4200 | 4300 |
|---|---|---|---|---|---|---|---|---|---|
| gateway | catalog | customer | inventory | order | notification | identity | notification worker | store app | admin portal |
