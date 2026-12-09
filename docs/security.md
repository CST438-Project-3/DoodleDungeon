# Security

This page records the security controls implemented in DoodleDungeon and the
remaining repository-level setup needed for the project.

## Threats and mitigations

### Information disclosure / tampering: cross-user access (IDOR)

**Threat:** A signed-in user changes a resource ID or submits another user's
guardian ID to read or change someone else's data.

**Mitigation:** Guardian and roster queries are scoped to the authenticated
principal. Roster creation and updates also verify that every selected guardian
belongs to that principal. The profile API exposes only `/me` routes and derives
the user ID from the principal.

**Evidence:** [GuardianIntegrationTest.java](../api-backend/src/test/java/com/cst438/doodledungeon/api/guardian/GuardianIntegrationTest.java)
tests cross-account guardian listing/fetching and owner spoofing;
[RosterIntegrationTest.java](../api-backend/src/test/java/com/cst438/doodledungeon/api/roster/RosterIntegrationTest.java)
tests cross-user roster listing, replacement, update, and deletion, as well as
rejecting foreign guardians; [UserControllerIntegrationTest.java](../api-backend/src/test/java/com/cst438/doodledungeon/api/user/UserControllerIntegrationTest.java)
covers the signed-in user's `/me` profile operations.

**HTML or DOM tampering:** Browser developer tools can change the ID shown on
a card or a button's request argument. That change is not trusted by the API:
the API requires a valid bearer token, derives the current user's ID from the
token principal, and uses that ID together with the submitted resource ID in
the database query. Therefore, editing a displayed roster or guardian ID and
resubmitting the request will not expose or change another account's data.

For a card-check demonstration, sign in to account A, obtain a resource ID
owned by account B, and submit a request using that ID as account A:

- Creating a roster with account B's guardian ID must return `400`.
- Updating or deleting account B's roster ID as account A must return `404`.
- Fetching account B's guardian ID as account A must return `404`.

The HTTP response is the security boundary; success depends on the API
owner check, not on whether the ID was originally visible in the page.

### Spoofing: token theft or replay

**Threat:** Anyone holding a bearer token can replay it until it expires.

**Mitigation:** The API validates the JWT signature, issuer, and expiry; tokens
expire after one hour by default. Google authorization-code exchange requires
PKCE, and OAuth redirect URIs are allow-listed. Serve the production API over
HTTPS and do not treat client-side storage as protection against XSS or token
theft.

**Evidence:** [SessionTokens.java](../api-backend/src/main/java/com/cst438/doodledungeon/api/auth/SessionTokens.java)
sets the signing and expiry checks;
[OAuthService.java](../api-backend/src/main/java/com/cst438/doodledungeon/api/auth/OAuthService.java)
checks redirect URIs and Google PKCE;
[GuardianIntegrationTest.java](../api-backend/src/test/java/com/cst438/doodledungeon/api/guardian/GuardianIntegrationTest.java)
rejects forged, expired, missing, and invalid tokens.

### Information disclosure: secret leakage

**Threat:** OAuth client secrets, the JWT signing key, or database credentials
are committed or bundled into the client.

**Mitigation:** Keep provider secrets, `APP_JWT_SECRET`, and database
credentials only in the API's environment (for example, Render environment
variables) or GitHub Actions secrets when a workflow needs them. Never put
server secrets in frontend configuration: every `EXPO_PUBLIC_*` value is
included in the client bundle. OAuth client IDs are public identifiers, not
secrets. Local `.env` files and key files are ignored by Git.

**Evidence:** [application.yml](../api-backend/src/main/resources/application.yml)
loads server credentials from environment variables;
[.gitignore](../.gitignore) excludes local credentials;
[app-frontend/.env.example](../app-frontend/.env.example) contains public
client configuration only; [gitleaks.yml](../.github/workflows/gitleaks.yml)
runs a secret scan on every pull request.

### Elevation of privilege / denial of service: vulnerable dependencies

**Threat:** An outdated Gradle or npm dependency contains a known vulnerability.

**Mitigation:** Dependabot checks both dependency ecosystems weekly and caps
each ecosystem at five open update pull requests. Dependency update pull
requests should be reviewed and pass the repository's CI checks before merge.

**Evidence:** [dependabot.yml](../.github/dependabot.yml) configures Gradle and
npm updates; [frontend-ci.yml](../.github/workflows/frontend-ci.yml) runs
backend tests and build checks on pull requests.

### Elevation of privilege / tampering: destructive admin action

**Threat:** An unauthorized user deletes another user's guardian through the
moderation endpoint, or an authorized administrator deletes one accidentally.

**Mitigation:** Admin routes require an authenticated user ID explicitly listed
in the API's `APP_ADMIN_USER_IDS` environment variable. Non-admin requests are
denied. Admin guardian deletion is permanent, so verify the target before
submitting the request and restrict this allow-list to trusted administrators.

**Evidence:** [application.yml](../api-backend/src/main/resources/application.yml)
maps `APP_ADMIN_USER_IDS` to the admin allow-list;
[GuardianModerationService.java](../api-backend/src/main/java/com/cst438/doodledungeon/api/guardian/GuardianModerationService.java)
enforces it; [AdminGuardianIntegrationTest.java](../api-backend/src/test/java/com/cst438/doodledungeon/api/guardian/AdminGuardianIntegrationTest.java)
checks that non-admins receive 403 when listing or deleting guardians.

## Repository-level follow-through

These controls are configured in GitHub rather than tracked in this repository:

- Enable and verify **Secret scanning push protection** in the repository's
  **Settings → Code security and analysis**. Push protection is available for
  public repositories.
- Review and merge at least one Dependabot pull request during the project.
  The configuration alone does not satisfy that requirement; record the
  reviewed, merged pull request as project evidence.

## Incident response and operational checks

### A user requests another user's resource

Requests for a guardian the caller does not own deliberately look like a
missing resource; this avoids confirming another user's resource IDs. With a
valid token for a different account:

In the examples, `API_BASE_URL` is the API origin without a trailing `/api`.

```sh
curl -i -H "Authorization: Bearer $OTHER_USER_TOKEN" \
  "$API_BASE_URL/api/guardians/$RESOURCE_ID"
```

Expected response:

```http
HTTP/1.1 404
Content-Type: application/json

{"error":"not_found","message":"Guardian not found"}
```

See the cross-account case in
[GuardianIntegrationTest.java](../api-backend/src/test/java/com/cst438/doodledungeon/api/guardian/GuardianIntegrationTest.java).

### Health and request logs

Only the health endpoint is exposed publicly; component details are disabled.
It checks the application and its database connection:

```sh
curl -i "$API_BASE_URL/actuator/health"
```

Healthy response: `200 {"status":"UP"}`. An unhealthy dependency returns
`503 {"status":"DOWN"}` without exposing component details. Each request gets
an `X-Request-Id` response header and a server log entry with that ID, the
matched route template, status, and duration. Authorization headers, query
strings, and request bodies are not logged. For example, the health integration
test emitted:

```text
request_id=10601a12-caec-41bb-8894-27df6f31b92b method=GET route=/actuator/health status=200 duration_ms=103
```

The ID and timing above are from a test run; production values differ. See
[RequestLoggingFilter.java](../api-backend/src/main/java/com/cst438/doodledungeon/api/RequestLoggingFilter.java),
[application.yml](../api-backend/src/main/resources/application.yml), and the
health case in
[GuardianIntegrationTest.java](../api-backend/src/test/java/com/cst438/doodledungeon/api/guardian/GuardianIntegrationTest.java).

### Roll back, then forward a production release

No production deployment definition or rollback workflow is checked into this
repository, so this is an operator-run procedure, not an automated action.
Perform a rollback drill in staging first; use production only with the
service owner's approval:

1. Record the current production deployment/commit and identify the preceding
   known-good release in the deployment provider (for example, the Render
   service's deployment history). Confirm the database schema is compatible
   with that release. Rolling back application code does not roll back Flyway
   migrations or restore deleted data.
2. Roll back the API service to that known-good deployment using the provider's
   deployment controls. Do not edit credentials or run ad hoc database
   migrations as part of the rollback.
3. Check `/actuator/health`, make a safe authenticated read request, and verify
   its status and `X-Request-Id` against the API logs. Record the deployment ID
   and results.
4. To forward again, deploy the exact current release/commit through the same
   provider controls. Repeat health and smoke checks before declaring recovery.
   If the current release is the cause, stop and forward to a reviewed fix
   instead of repeatedly redeploying it.

This task does not perform a production rollback or forward deployment.

### Revoke an administrator

The API reads `APP_ADMIN_USER_IDS` at startup; admin status is not carried in
the user's JWT. Remove the user's UUID from that environment variable in the
API service configuration, save the change, and restart/redeploy the API.
Then use the user's still-valid bearer token to verify the revocation:

```sh
curl -i -H "Authorization: Bearer $FORMER_ADMIN_TOKEN" \
  "$API_BASE_URL/api/admin/guardians"
```

Expected response:

```http
HTTP/1.1 403
Content-Type: application/json

{"error":"request_failed","message":"Admin access is required."}
```

The non-admin 403 behavior is covered in
[AdminGuardianIntegrationTest.java](../api-backend/src/test/java/com/cst438/doodledungeon/api/guardian/AdminGuardianIntegrationTest.java).

### Rotate a leaked secret

Treat a leaked credential as compromised even if it is removed from the
repository. Do not paste the value into an issue, log, or incident report.

1. Identify the credential type and owner. Revoke or rotate it at its issuer
   first (OAuth provider, database provider, or JWT signing key).
2. Put the replacement only in the API's secret store (for example, Render
   environment variables). Update GitHub Actions secrets only if a workflow
   actually needs that credential. Never put it in `EXPO_PUBLIC_*`.
3. Restart/redeploy the API and verify the affected integration. For a database
   credential, use an overlap period with a second credential if the provider
   supports it, confirm the API reconnects, then revoke the old credential.
4. Rotating `APP_JWT_SECRET` invalidates all existing sessions; expect users to
   sign in again. Rotating an OAuth client secret requires the matching server
   configuration to be updated and the API restarted.
5. Run the secret scan and review the exposure scope. Removing a value from Git
   history does not make the old credential safe; retain the rotated value
   nowhere in source control.

### Database unreachable

Database connection failures return `503` with a generic body; internal
connection details are not sent to clients:

```json
{"error":"service_unavailable","message":"The service is temporarily unavailable. Please try again later."}
```

The frontend API client uses the response message for its request error.
The API log records the request ID, status, and exception class, not database
credentials or SQL values. Follow this recovery checklist:

1. Check `/actuator/health` and find the failed request using its
   `X-Request-Id` in the API logs.
2. Check the database provider's service status, connection limits, network
   rules, and the API's configured datasource URL and credential names. Inspect
   secret values only in the authorized provider console; do not copy them
   into logs or tickets.
3. Restore provider/network availability or correct the environment
   configuration, then restart the API only if required for the change.
   Do not disable authentication, expose actuator details, or turn off
   migrations as an outage workaround.
4. Verify health returns `UP`, then perform a safe authenticated read and
   check its request log. Escalate suspected data loss to the database owner
   and use the provider's approved backup/restore process.

Production backup ownership, restore steps, and recovery objectives are not
defined in this repository; establish them with the database owner before a
real data-loss incident.
