#!/usr/bin/env bash
set -Eeuo pipefail

# Usage: ./deploy-backend-slot.sh <Azure-DevOps-Build-ID>

if [[ $# -ne 1 ]]; then
    echo "Usage: $0 <image-build-id>"
    exit 2
fi

IMAGE_TAG="$1"

if [[ ! "$IMAGE_TAG" =~ ^[A-Za-z0-9_.-]+$ ]]; then
    echo "FAILED: Invalid Docker image tag."
    exit 2
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
PROJECT_ROOT="$(cd "$SERVER_DIR/.." && pwd)"

ENV_FILE="${ENV_FILE_PATH:-$PROJECT_ROOT/.env}"
COMPOSE_FILE="$SERVER_DIR/deployment/compose/backend-slot.compose.yml"
ACTIVE_CONFIG="${ACTIVE_CONFIG_PATH:-$SERVER_DIR/deployment/nginx/active-gateway.conf}"

EDGE_CONTAINER="devops-store-edge-nginx"
RABBITMQ_CONTAINER="devops-store-rabbitmq"

echo "========== BACKEND BLUE-GREEN DEPLOYMENT =========="
echo "Image Build ID: $IMAGE_TAG"

# Load existing local credentials.
if [[ ! -r "$ENV_FILE" ]]; then
    echo "FAILED: Root .env file is missing or unreadable."
    exit 1
fi

set -a
source "$ENV_FILE"
set +a

: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"
: "${RABBITMQ_DEFAULT_USER:?RABBITMQ_DEFAULT_USER is required}"
: "${RABBITMQ_DEFAULT_PASS:?RABBITMQ_DEFAULT_PASS is required}"
: "${JWT_SIGNING_KEY:?JWT_SIGNING_KEY is required}"
: "${IDENTITY_SEED_PASSWORD_0:?IDENTITY_SEED_PASSWORD_0 is required}"
: "${IDENTITY_SEED_PASSWORD_1:?IDENTITY_SEED_PASSWORD_1 is required}"

# Identify the currently active slot.
if grep -Eq 'set[[:space:]]+\$active_gateway[[:space:]]+devops-store-blue-gateway:5000;' "$ACTIVE_CONFIG"; then
    ACTIVE_SLOT="blue"
    INACTIVE_SLOT="green"
elif grep -Eq 'set[[:space:]]+\$active_gateway[[:space:]]+devops-store-green-gateway:5000;' "$ACTIVE_CONFIG"; then
    ACTIVE_SLOT="green"
    INACTIVE_SLOT="blue"
else
    echo "FAILED: Cannot identify the active Gateway in Nginx configuration."
    exit 1
fi

echo "Currently active slot: $ACTIVE_SLOT"
echo "Deployment target slot: $INACTIVE_SLOT"

if [[ "$INACTIVE_SLOT" == "blue" ]]; then
    GATEWAY_HOST_PORT="5100"
else
    GATEWAY_HOST_PORT="5200"
fi

# Verify required infrastructure.
for container in "$EDGE_CONTAINER" "$RABBITMQ_CONTAINER" \
    devops-store-postgres devops-store-redis; do

    state="$(docker inspect --format '{{.State.Running}}' "$container" 2>/dev/null || true)"

    if [[ "$state" != "true" ]]; then
        echo "FAILED: Required infrastructure container is not running: $container"
        exit 1
    fi
done

docker network inspect devops-store-network >/dev/null

# Construct PostgreSQL connection strings safely.
escape_connection_password() {
    local value="$1"
    value="${value//\'/\'\'}"
    printf "%s" "$value"
}

DB_PASSWORD="$(escape_connection_password "$POSTGRES_PASSWORD")"

export REGISTRY="mahir339"
export IMAGE_TAG
export DEPLOYMENT_SLOT="$INACTIVE_SLOT"
export GATEWAY_HOST_PORT

export STORE_ORIGIN="http://store.dits.local"
export ADMIN_ORIGIN="http://admin.dits.local"

export IDENTITY_DB_CONNECTION="Host=postgres;Port=5432;Database=identity_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"
export CATALOG_DB_CONNECTION="Host=postgres;Port=5432;Database=catalog_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"
export CUSTOMER_DB_CONNECTION="Host=postgres;Port=5432;Database=customers_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"
export INVENTORY_DB_CONNECTION="Host=postgres;Port=5432;Database=inventory_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"
export ORDER_DB_CONNECTION="Host=postgres;Port=5432;Database=ordering_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"
export NOTIFICATION_DB_CONNECTION="Host=postgres;Port=5432;Database=notifications_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"

# Construct the RabbitMQ URI with URL-encoded credentials.
export RABBITMQ_CONNECTION="$(
    python3 -c '
import os
from urllib.parse import quote
user = quote(os.environ["RABBITMQ_DEFAULT_USER"], safe="")
password = quote(os.environ["RABBITMQ_DEFAULT_PASS"], safe="")
print(f"amqp://{user}:{password}@rabbitmq:5672/%2F")
'
)"

# Supply Identity seed passwords and JWT signing key.
export IDENTITY_SEED_PASSWORD_0
export IDENTITY_SEED_PASSWORD_1
export JWT_SIGNING_KEY

COMPOSE_PROJECT="devops-store-${INACTIVE_SLOT}"

echo
echo "========== VALIDATING COMPOSE CONFIGURATION =========="

docker compose \
    --project-name "$COMPOSE_PROJECT" \
    -f "$COMPOSE_FILE" \
    config -q

echo "SUCCESS: Compose configuration is valid."

echo
echo "========== PULLING DOCKER HUB IMAGES =========="

docker compose \
    --project-name "$COMPOSE_PROJECT" \
    -f "$COMPOSE_FILE" \
    pull

echo
echo "========== DEPLOYING INACTIVE SLOT =========="

docker compose \
    --project-name "$COMPOSE_PROJECT" \
    -f "$COMPOSE_FILE" \
    up -d --no-build

echo
echo "========== BACKEND HEALTH CHECKS =========="

bash "$SCRIPT_DIR/check-backend-slot.sh" \
    "$INACTIVE_SLOT" \
    "$GATEWAY_HOST_PORT" \
    "$RABBITMQ_CONTAINER"

echo
echo "========== SWITCHING NGINX TRAFFIC =========="

PREVIOUS_CONFIG="$(cat "$ACTIVE_CONFIG")"

printf 'set $active_gateway devops-store-%s-gateway:5000;\n' \
    "$INACTIVE_SLOT" > "$ACTIVE_CONFIG"

if ! docker exec "$EDGE_CONTAINER" nginx -t; then
    echo "FAILED: Nginx configuration test failed. Restoring previous configuration."
    printf '%s\n' "$PREVIOUS_CONFIG" > "$ACTIVE_CONFIG"
    exit 1
fi

if ! docker exec "$EDGE_CONTAINER" nginx -s reload; then
    echo "FAILED: Nginx reload failed. Restoring previous configuration."
    printf '%s\n' "$PREVIOUS_CONFIG" > "$ACTIVE_CONFIG"
    docker exec "$EDGE_CONTAINER" nginx -t
    docker exec "$EDGE_CONTAINER" nginx -s reload
    exit 1
fi

echo
echo "========== DEPLOYMENT SUCCESSFUL =========="
echo "Previous active slot: $ACTIVE_SLOT"
echo "New active slot:      $INACTIVE_SLOT"
echo "Docker image tag:     $IMAGE_TAG"
echo "Gateway host port:    $GATEWAY_HOST_PORT"
echo "Nginx traffic switched successfully."
echo "Previous slot remains available for rollback."
