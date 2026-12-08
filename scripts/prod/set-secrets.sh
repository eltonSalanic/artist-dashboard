#!/usr/bin/env bash
# Puts Band Wall's production secrets into Railway ("API Prod") without
# printing them. Each prompt hides what you type or paste. Press Enter on a
# prompt to skip it (you can run the script again later for the rest).
# Nothing is deployed: variables are set with --skip-deploys.
set -euo pipefail

P=6af2fecc-cfe7-42d8-8d67-04b09b47c6fb   # Railway project "bandwall"
E=production                             # Railway environment name
S="API Prod"

put() { # name value
  printf '%s' "$2" | railway variable set "$1" --stdin -p "$P" -e "$E" -s "$S" --skip-deploys >/dev/null
  echo "  set $1"
}
ask() { # prompt -> REPLY (hidden)
  local v; read -r -s -p "$1: " v; echo; REPLY="$v"
}

echo "== Cloudflare R2 token for bandwall-attachments-prod (Object Read & Write, that bucket only)"
echo "   Use the two S3 values: Access Key ID (32 characters) and Secret Access Key (64)."
echo "   Not the 'Token value' shown above them."
ask "R2 Access Key ID"
if [[ -n "$REPLY" ]]; then
  [[ "$REPLY" =~ ^[0-9a-f]{32}$ ]] || { echo "  That isn't a 32-character Access Key ID. Nothing set."; exit 1; }
  put R2_ACCESS_KEY_ID "$REPLY"
fi
ask "R2 Secret Access Key"
if [[ -n "$REPLY" ]]; then
  [[ "$REPLY" =~ ^[0-9a-f]{64}$ ]] || { echo "  That isn't a 64-character Secret Access Key. Not set."; exit 1; }
  put R2_SECRET_ACCESS_KEY "$REPLY"
fi

echo "== Resend API key (Sending access, domain mail.bandwall.app only)"
ask "Resend API key (re_...), Enter to skip"; if [[ -n "$REPLY" ]]; then put RESEND_API_KEY "$REPLY"; fi

unset REPLY
echo "Done. Then redeploy API Prod (the variables were set with --skip-deploys)."
