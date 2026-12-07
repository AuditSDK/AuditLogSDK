#!/usr/bin/env bash
set -euo pipefail

API_URL="${API_URL:-http://localhost:3001}"
API_KEY="${API_KEY:-dev-admin-key}"

echo "==> health"
curl -fsS "$API_URL/healthz" | tee /dev/stderr | grep -q '"status":"ok"'

echo "==> emit demo events"
pnpm demo:emit

echo "==> wait for worker"
sleep 2

echo "==> query events"
TOTAL=$(curl -fsS -H "Authorization: Bearer $API_KEY" "$API_URL/v1/events?limit=1" | python3 -c 'import sys,json; print(json.load(sys.stdin)["total"])')
echo "total=$TOTAL"
test "$TOTAL" -ge 1

echo "==> integrity"
curl -fsS -H "Authorization: Bearer $API_KEY" "$API_URL/v1/integrity/verify" | tee /dev/stderr | grep -q '"valid": true\|"valid":true'

echo "Smoke OK"
