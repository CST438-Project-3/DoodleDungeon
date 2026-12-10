# DoodleDungeon operations runbook

Frontend: <https://doodledungeon-1.onrender.com>. Database: Supabase PostgreSQL.
A teammate reports that both Render services deploy from `main` and that Render
builds the API from [`api-backend/Dockerfile`](../api-backend/Dockerfile).

**To complete with the Render owner:** API URL, both service names, API Docker
build settings, and each service's auto-deploy setting. These are not stored in
the repo. Keep credentials and deploy hook URLs out of this document.

## Deploy a release

1. Check the PR, CI results, and any new Flyway migrations before merging.

2. Merge into `main` and record the commit SHA. In each Render service's
   **Deploys** page, confirm that commit reached **Live**. If auto-deploy is
   off, ask the service owner to deploy that commit. See
   [Render's deploy settings](https://render.com/docs/deploys).

3. The merge captain [publishes a GitHub Release](https://github.com/CST438-Project-3/DoodleDungeon/releases)
   tagged at that commit, with notes generated from merged PRs. Record its URL.

4. Run the health and signed-in checks below. If either fails, roll back.

**Deployment gap:** Render is reported to follow `main`, so it may deploy before
the release is published. That does not meet the release-only requirement. The
[CI workflow](../.github/workflows/frontend-ci.yml) publishes a frontend checks
image to GHCR; it does not publish or deploy the API image.

## Verify a deployment and recognize a healthy response

Replace `YOUR-API-SERVICE` with the name supplied by the Render owner:

```sh
curl -i "https://YOUR-API-SERVICE.onrender.com/actuator/health"
```

Healthy means HTTP `200`, an `X-Request-Id` header, and JSON containing
`"status":"UP"`. A database outage may return `503` and `"status":"DOWN"`.
If the service is sleeping, give it time to start. Then open the frontend and
load your own rosters while signed in. Record the release tag, Render deploy ID,
and health status.

Locally, start the API with `docker compose up -d api` and check
`http://localhost:8080/actuator/health`.

## Roll back to the previous release

1. Find the previous working release's commit and its deploy in Render. Record
   the current deploy ID. Check that older code can use the current database
   schema; app rollback does not undo Flyway migrations.

2. In the API service's **Deploys** page, select the older deploy and click
   **Rollback → Rollback to this deploy**. If unavailable, ask the service
   owner to deploy that commit. See [Render's rollback guide](https://render.com/docs/rollbacks).

3. Repeat the health and signed-in checks. Record the new deploy ID. If the
   frontend caused the problem, roll back its Render service separately.

4. After fixing the problem, deploy a reviewed release and check it again.
   Render disables auto-deploy after a dashboard rollback; the service owner
   must re-enable it when appropriate.

## Find logs and trace a request

- **API in production:** Render API service → **Logs**. Search for the request
  ID from the `X-Request-Id` response header.
- **API locally:** `docker compose logs -f api`; in PowerShell, search with
  `docker compose logs api | Select-String 'request_id=YOUR-ID'`.
- **Frontend:** Browser developer console; Render frontend service → **Logs**.
- **Database:** Supabase project → database logs (ask the database owner).

The API returns `X-Request-Id` and logs one line per request, for example:

```text
request_id=<UUID> method=GET route=/actuator/health status=200 duration_ms=103
```

The log includes method, route, status, and duration. It does not include
authorization headers or request bodies.

## Rotate a secret

1. Identify the exposed secret. Rotate OAuth secrets with GitHub/Google and
   database credentials with Supabase. Generate a new `APP_JWT_SECRET` for the
   API if that key was exposed.

2. Update the matching variable in the Render **API** service and redeploy.
   Never put secrets in Git, `EXPO_PUBLIC_*`, logs, or tickets. Update GitHub
   Actions secrets only if a workflow uses them.

3. Check health and test the affected sign-in or database connection. If
   Supabase allows overlapping credentials, confirm the new one works before
   revoking the old one.

4. Expect users to sign in again after rotating `APP_JWT_SECRET`. If the old
   value reached Git history, treat it as compromised and run the secret scan.

Variable names are in [`api-backend/.env.example`](../api-backend/.env.example).
Local values belong in ignored `api-backend/.env`; production values belong in
[Render's API environment settings](https://render.com/docs/configure-environment-variables).

## Database unreachable

1. Check API health and Render API logs. Database failures during startup may
   mention a connection or Flyway error. A failed request may return `503`.

2. Ask the database owner to check Supabase status, connections, network
   access, and logs. Confirm Render has `SUPABASE_DB_URL`,
   `SUPABASE_DB_USERNAME`, and `SUPABASE_DB_PASSWORD` configured.

3. Restore the database connection or correct the API settings. Redeploy if
   the settings changed.

4. Confirm health is `UP`, make a signed-in read, and find its request ID in
   the API logs. If data was lost, contact the database owner about restore.

**Still needed:** The database owner should add a backup and restore procedure.
