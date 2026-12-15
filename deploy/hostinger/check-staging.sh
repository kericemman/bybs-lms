#!/usr/bin/env bash
set -euo pipefail

echo "Checking BYBS LMS staging..."

wait_for_api() {
  local url="$1"
  local label="$2"
  local attempts=12

  for attempt in $(seq 1 "$attempts"); do
    local response
    if response="$(curl -fsS --max-time 8 "$url" 2>/dev/null)"; then
      printf '%s\n' "$response"
      return 0
    fi

    if [ "$attempt" -lt "$attempts" ]; then
      echo "$label is not ready yet (attempt $attempt/$attempts); retrying in 5 seconds."
      sleep 5
    fi
  done

  echo "$label did not become ready after $attempts attempts."
  curl -fsS --max-time 8 "$url"
}

wait_for_api "https://api.lms.buildyourbestself.org/health" "API health check"
wait_for_api "https://api.lms.buildyourbestself.org/ready" "API readiness check"
curl -fsSI https://lms.buildyourbestself.org | head -n 1
curl -fsSI https://lms.buildyourbestself.org/login | head -n 1
curl -fsSI https://lms.buildyourbestself.org/forgot-password | head -n 1
curl -fsSI https://lms.buildyourbestself.org/verify-certificate/staging-check | head -n 1
curl -fsSI https://lms.buildyourbestself.org/manifest.webmanifest | head -n 1
curl -fsSI https://lms.buildyourbestself.org/service-worker.js | head -n 1
curl -fsSI https://admin.lms.buildyourbestself.org | head -n 1
curl -fsSI https://admin.lms.buildyourbestself.org/manifest.webmanifest | head -n 1
curl -fsSI https://admin.lms.buildyourbestself.org/service-worker.js | head -n 1
curl -fsSI https://mentor.lms.buildyourbestself.org | head -n 1
curl -fsSI https://mentor.lms.buildyourbestself.org/forgot-password | head -n 1
curl -fsSI https://mentor.lms.buildyourbestself.org/manifest.webmanifest | head -n 1
curl -fsSI https://mentor.lms.buildyourbestself.org/service-worker.js | head -n 1

echo "Staging checks completed."
