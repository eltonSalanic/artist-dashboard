#!/usr/bin/env bash
# Two webhooks for the prod API. Values go through the clipboard only:
# nothing is printed. Follow the prompts.
set -euo pipefail
P=6af2fecc-cfe7-42d8-8d67-04b09b47c6fb; E=production; S="API Prod"

echo "== 1. RevenueCat"
railway variable list -p "$P" -e "$E" -s "$S" --json 2>/dev/null \
  | python3 -c "import json,sys;sys.stdout.write(json.load(sys.stdin)['REVENUECAT_WEBHOOK_AUTH'])" | pbcopy
cat <<'TXT'
The prod webhook's Authorization value is now on your clipboard.
RevenueCat → Band Wall project → Integrations → Webhooks → + New webhook:
  Name:                 Production API
  URL:                  https://api.bandwall.app/billing/revenuecat/webhook
  Authorization header: paste (Cmd+V)
  Environment:          Both production and sandbox (TestFlight buys are sandbox)
  Events:               All events, App: All apps
Save it.
TXT
read -r -p "Press Enter when saved... " _
printf '' | pbcopy

echo
echo "== 2. Resend (bounces and complaints)"
cat <<'TXT'
Resend → Webhooks → Add webhook:
  Endpoint URL: https://api.bandwall.app/webhooks/resend
  Events:       email.bounced and email.complained
Create it, open it, and copy its Signing Secret (whsec_...).
TXT
read -r -p "Press Enter once the signing secret is on your clipboard... " _
SECRET=$(pbpaste)
if [[ "$SECRET" != whsec_* ]]; then
  echo "The clipboard doesn't hold a whsec_ secret; run the script again."; exit 1
fi
printf '%s' "$SECRET" | railway variable set RESEND_WEBHOOK_SECRET --stdin -p "$P" -e "$E" -s "$S" >/dev/null
unset SECRET; printf '' | pbcopy
echo "  set RESEND_WEBHOOK_SECRET (API Prod redeploys)"
echo "Done."
