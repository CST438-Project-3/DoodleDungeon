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
checks that non-admins cannot list or delete guardians.

## Repository-level follow-through

These controls are configured in GitHub rather than tracked in this repository:

- Enable and verify **Secret scanning push protection** in the repository's
  **Settings → Code security and analysis**. Push protection is available for
  public repositories.
- Review and merge at least one Dependabot pull request during the project.
  The configuration alone does not satisfy that requirement; record the
  reviewed, merged pull request as project evidence.
