#!/usr/bin/env bash

set -euo pipefail

script_directory="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repository_root="$(cd -- "$script_directory/.." && pwd)"
backend_example="$repository_root/api-backend/.env.example"
backend_environment="$repository_root/api-backend/.env"
frontend_example="$repository_root/app-frontend/.env.example"
frontend_environment="$repository_root/app-frontend/.env"

copy_example_if_missing() {
  local example="$1"
  local destination="$2"

  if [[ ! -f "$example" ]]; then
    printf 'Required example file was not found: %s\n' "$example" >&2
    exit 1
  fi

  if [[ -f "$destination" ]]; then
    printf 'Keeping existing %s\n' "$destination"
    return
  fi

  cp "$example" "$destination"
  printf 'Created %s\n' "$destination"
}

copy_example_if_missing "$backend_example" "$backend_environment"
copy_example_if_missing "$frontend_example" "$frontend_environment"

existing_secret="$({
  awk -F= '
    /^[[:space:]]*APP_JWT_SECRET[[:space:]]*=/ {
      sub(/^[^=]*=/, "")
      gsub(/^[[:space:]"'\'' ]+|[[:space:]"'\'' ]+$/, "")
      print
      exit
    }
  ' "$backend_environment"
} || true)"

if [[ -n "$existing_secret" ]]; then
  printf 'Keeping the existing APP_JWT_SECRET in api-backend/.env.\n'
else
  if ! command -v openssl >/dev/null 2>&1; then
    printf 'OpenSSL is required to generate APP_JWT_SECRET.\n' >&2
    exit 1
  fi

  generated_secret="$(openssl rand -base64 32 | tr -d '\r\n')"
  temporary_file="$(mktemp "${TMPDIR:-/tmp}/doodledungeon-env.XXXXXX")"
  trap 'rm -f "$temporary_file"' EXIT

  # Replaces an empty entry or adds one if an older example file did not
  # contain APP_JWT_SECRET. Existing non-empty secrets are never overwritten.
  awk -v secret="$generated_secret" '
    BEGIN { found = 0 }
    /^[[:space:]]*APP_JWT_SECRET[[:space:]]*=/ {
      if (!found) {
        print "APP_JWT_SECRET=" secret
        found = 1
      }
      next
    }
    { print }
    END {
      if (!found) {
        print "APP_JWT_SECRET=" secret
      }
    }
  ' "$backend_environment" > "$temporary_file"

  mv "$temporary_file" "$backend_environment"
  trap - EXIT
  printf 'Generated a local APP_JWT_SECRET in api-backend/.env.\n'
fi

printf '\nLocal environment files are ready.\n'
printf 'Add your OAuth client IDs and secrets to api-backend/.env.\n'
printf 'Add the matching EXPO_PUBLIC client IDs to app-frontend/.env.\n'
printf 'Then start the local API with: docker compose up -d api\n'
