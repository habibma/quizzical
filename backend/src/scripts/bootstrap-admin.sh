
#!/bin/bash
set -e

read -r -p "Admin name: " ADMIN_NAME
read -r -p "Admin email: " ADMIN_EMAIL
read -r -s -p "Admin password: " ADMIN_PASSWORD
echo

if [ "${#ADMIN_PASSWORD}" -lt 12 ]; then
  echo "Password must contain at least 12 characters."
  exit 1
fi

docker compose exec \
  -e ADMIN_NAME="$ADMIN_NAME" \
  -e ADMIN_EMAIL="$ADMIN_EMAIL" \
  -e ADMIN_PASSWORD="$ADMIN_PASSWORD" \
  backend node src/scripts/bootstrapPlatformAdmin.js

unset ADMIN_NAME ADMIN_EMAIL ADMIN_PASSWORD
