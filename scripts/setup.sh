#!/usr/bin/env bash
# First-time publish. Run once: npm run setup
set -euo pipefail
cd "$(dirname "$0")/.."
export WRANGLER_HIDE_BANNER=true

echo "1/5  Signing in to Cloudflare (a browser window will open)"
npx wrangler whoami 2>/dev/null | grep -q "You are logged in" || npx wrangler login

read -rsp "2/5  Choose your Studio password (12+ characters): " PASSWORD; echo
[ "${#PASSWORD}" -ge 12 ] || { echo "Use at least 12 characters, then run this again."; exit 1; }
read -rsp "     Type it again: " AGAIN; echo
[ "$PASSWORD" = "$AGAIN" ] || { echo "Those did not match. Run this again."; exit 1; }

echo "3/5  Creating your database"
d1_id() { npx wrangler d1 list --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s.slice(s.search(/^\[/m))).find(n=>n.name==="portfolio")?.uuid||""))'; }
[ -n "$(d1_id)" ] || npx wrangler d1 create portfolio </dev/null
ID=$(d1_id)
[ -n "$ID" ] || { echo "Could not create the database."; exit 1; }
node -e 'const fs=require("fs");const f="wrangler.jsonc";fs.writeFileSync(f,fs.readFileSync(f,"utf8").replace(/"database_id": "[^"]*"/,`"database_id": "${process.argv[1]}"`))' "$ID"

echo "4/5  Publishing"
npm run deploy

echo "5/5  Locking the Studio with your password"
printf '%s' "$PASSWORD" | npx wrangler secret put ADMIN_PASSWORD
openssl rand -hex 32 | tr -d '\n' | npx wrangler secret put SESSION_SECRET
grep '^CLOUDINARY_URL=' .dev.vars | cut -d= -f2- | tr -d '\n' | npx wrangler secret put CLOUDINARY_URL

echo
echo "Done. Your address is the workers.dev link above. Add /admin to it to upload photos."
