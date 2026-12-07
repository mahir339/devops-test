#!/usr/bin/env bash
set -Eeuo pipefail

# Serialize backend deployments because services share routing configuration.
exec 8>/tmp/devops-store-backend-deployment.lock
if ! flock -w 900 8; then
    echo "ERROR: Another backend deployment is still running."
    exit 1
fi

# Usage:
# ./deploy-backend-service.sh <service> <image-tag>

if [[ $# -ne 2 ]]; then
    echo "Usage: $0 <service> <image-tag>"
    exit 2
fi

SERVICE="$1"
IMAGE_TAG="$2"

if [[ ! "$IMAGE_TAG" =~ ^[A-Za-z0-9_.-]+$ ]]; then
    echo "FAILED: Invalid Docker image tag."
    exit 2
fi

case "$SERVICE" in
    identity)     PORT=5006 ;;
    catalog)      PORT=5001 ;;
    customer)     PORT=5002 ;;
    inventory)    PORT=5003 ;;
    order)        PORT=5004 ;;
    notification) PORT=5005 ;;
    gateway)      PORT=5000 ;;
    notification-worker)
        echo "FAILED: Notification Worker requires its dedicated deployment strategy."
        exit 2
        ;;
    *)
        echo "FAILED: Unsupported backend service: $SERVICE"
        exit 2
        ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
PROJECT_ROOT="$(cd "$SERVER_DIR/.." && pwd)"

ENV_FILE="${ENV_FILE_PATH:-/home/azureuser/devops-store/.env}"
COMPOSE_FILE="$SERVER_DIR/deployment/compose/backend-slot.cloud.compose.yml"

ROUTER_CONTAINER="devops-store-service-router"
EDGE_CONTAINER="devops-store-edge-nginx"

echo "========== SERVICE-SPECIFIC BLUE-GREEN DEPLOYMENT =========="
echo "Service:    $SERVICE"
echo "Image tag:  $IMAGE_TAG"

# Load deployment credentials.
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

# Select the routing configuration for this service.
if [[ "$SERVICE" == "gateway" ]]; then
    ACTIVE_CONFIG="/home/azureuser/devops-store/runtime/nginx/active-gateway.conf"
    ROUTE_CONTAINER="$EDGE_CONTAINER"
    ACTIVE_PATTERN='set[[:space:]]+\$active_gateway[[:space:]]+devops-store-(blue|green)-gateway:5000;'
else
    ACTIVE_CONFIG="/home/azureuser/devops-store/runtime/nginx/active-services.conf"
    ROUTE_CONTAINER="$ROUTER_CONTAINER"
    ACTIVE_PATTERN="set[[:space:]]+\\\$${SERVICE}_upstream[[:space:]]+devops-store-(blue|green)-${SERVICE}:${PORT};"
fi

# Determine the active slot for this particular service.
if grep -Eq "$ACTIVE_PATTERN" "$ACTIVE_CONFIG"; then
    ACTIVE_SLOT="$(grep -E "$ACTIVE_PATTERN" "$ACTIVE_CONFIG" |
        sed -E 's/.*devops-store-(blue|green)-.*/\1/')"
else
    echo "FAILED: Cannot identify the active slot for $SERVICE."
    exit 1
fi

if [[ "$ACTIVE_SLOT" == "blue" ]]; then
    INACTIVE_SLOT="green"
else
    INACTIVE_SLOT="blue"
fi

echo "Active slot:   $ACTIVE_SLOT"
echo "Target slot:   $INACTIVE_SLOT"

# Check only the infrastructure required by the selected service.
REQUIRED_CONTAINERS=(devops-store-postgres "$ROUTER_CONTAINER")

case "$SERVICE" in
    catalog)
        REQUIRED_CONTAINERS+=(devops-store-redis)
        ;;
    inventory|order)
        REQUIRED_CONTAINERS+=(devops-store-rabbitmq)
        ;;
    gateway)
        REQUIRED_CONTAINERS+=("$EDGE_CONTAINER")
        ;;
esac

for container in "${REQUIRED_CONTAINERS[@]}"; do
    state="$(docker inspect --format '{{.State.Running}}' \
        "$container" 2>/dev/null || true)"

    if [[ "$state" != "true" ]]; then
        echo "FAILED: Required container is not running: $container"
        exit 1
    fi
done

docker network inspect devops-store-network >/dev/null

# Prepare environment variables required by the Compose file.
escape_connection_password() {
    local value="$1"
    value="${value//\'/\'\'}"
    printf "%s" "$value"
}

DB_PASSWORD="$(escape_connection_password "$POSTGRES_PASSWORD")"

export REGISTRY="mahir339"
export IMAGE_TAG
export DEPLOYMENT_SLOT="$INACTIVE_SLOT"

if [[ "$INACTIVE_SLOT" == "blue" ]]; then
    export GATEWAY_HOST_PORT="5100"
else
    export GATEWAY_HOST_PORT="5200"
fi

: "${STORE_ORIGIN:?STORE_ORIGIN must be supplied by DevOps-Store-Cloud-Config}"
: "${ADMIN_ORIGIN:?ADMIN_ORIGIN must be supplied by DevOps-Store-Cloud-Config}"
export STORE_ORIGIN ADMIN_ORIGIN

export IDENTITY_DB_CONNECTION="Host=postgres;Port=5432;Database=identity_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"
export CATALOG_DB_CONNECTION="Host=postgres;Port=5432;Database=catalog_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"
export CUSTOMER_DB_CONNECTION="Host=postgres;Port=5432;Database=customers_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"
export INVENTORY_DB_CONNECTION="Host=postgres;Port=5432;Database=inventory_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"
export ORDER_DB_CONNECTION="Host=postgres;Port=5432;Database=ordering_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"
export NOTIFICATION_DB_CONNECTION="Host=postgres;Port=5432;Database=notifications_db;Username=${POSTGRES_USER};Password='${DB_PASSWORD}'"

export RABBITMQ_CONNECTION="$(
    python3 -c '
import os
from urllib.parse import quote
user = quote(os.environ["RABBITMQ_DEFAULT_USER"], safe="")
password = quote(os.environ["RABBITMQ_DEFAULT_PASS"], safe="")
print(f"amqp://{user}:{password}@rabbitmq:5672/%2F")
'
)"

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
echo "========== PULLING ONLY $SERVICE IMAGE =========="

docker compose \
    --project-name "$COMPOSE_PROJECT" \
    -f "$COMPOSE_FILE" \
    pull "$SERVICE"

echo
echo "========== DEPLOYING ONLY $SERVICE =========="

docker compose \
    --project-name "$COMPOSE_PROJECT" \
    -f "$COMPOSE_FILE" \
    up -d --no-deps --no-build "$SERVICE"

echo
echo "========== TARGETED HEALTH CHECK =========="

bash "$SCRIPT_DIR/check-backend-service.sh" \
    "$SERVICE" "$INACTIVE_SLOT"

echo
echo "========== PREPARING ROUTE SWITCH =========="

PREVIOUS_CONFIG="$(cat "$ACTIVE_CONFIG")"

# Update only the selected service's routing entry.
# Writing to the existing file preserves its bind-mounted inode.
if ! python3 - "$ACTIVE_CONFIG" "$SERVICE" "$INACTIVE_SLOT" "$PORT" <<'PY'
import re
import sys

path, service, slot, port = sys.argv[1:]

with open(path, "r", encoding="utf-8") as file:
    lines = file.read().splitlines()

if service == "gateway":
    pattern = re.compile(
        r"^set\s+\$active_gateway\s+"
        r"devops-store-(?:blue|green)-gateway:5000;$"
    )
    replacement = (
        f"set $active_gateway devops-store-{slot}-gateway:5000;"
    )
else:
    pattern = re.compile(
        rf"^set\s+\${re.escape(service)}_upstream\s+"
        rf"devops-store-(?:blue|green)-{re.escape(service)}:{port};$"
    )
    replacement = (
        f"set ${service}_upstream "
        f"devops-store-{slot}-{service}:{port};"
    )

matches = [i for i, line in enumerate(lines) if pattern.fullmatch(line)]

if len(matches) != 1:
    print(
        f"FAILED: Expected exactly one routing entry for {service}; "
        f"found {len(matches)}."
    )
    sys.exit(1)

lines[matches[0]] = replacement

with open(path, "w", encoding="utf-8") as file:
    file.write("\n".join(lines) + "\n")

print(f"SUCCESS: Prepared {service} route for {slot}.")
PY
then
    echo "FAILED: Could not prepare the routing configuration."
    exit 1
fi

# Restore the previous configuration and reload Nginx.
rollback_route() {
    echo "========== RESTORING PREVIOUS ROUTE =========="

    printf '%s\n' "$PREVIOUS_CONFIG" > "$ACTIVE_CONFIG"

    docker exec "$ROUTE_CONTAINER" nginx -t
    docker exec "$ROUTE_CONTAINER" nginx -s reload

    echo "SUCCESS: Previous route restored."
}

echo
echo "========== VALIDATING NGINX CONFIGURATION =========="

if ! docker exec "$ROUTE_CONTAINER" nginx -t; then
    echo "FAILED: Nginx configuration test failed."
    rollback_route
    exit 1
fi

echo
echo "========== RELOADING NGINX =========="

if ! docker exec "$ROUTE_CONTAINER" nginx -s reload; then
    echo "FAILED: Nginx reload failed."
    rollback_route
    exit 1
fi

echo
echo "========== VERIFYING NEW ROUTE =========="

if [[ "$SERVICE" == "gateway" ]]; then
    if ! docker exec "$EDGE_CONTAINER" \
        wget -T 5 -q -O /dev/null \
        http://127.0.0.1/health/ready; then

        echo "FAILED: Gateway post-switch health check failed."
        rollback_route
        exit 1
    fi
else
    if ! docker exec "$ROUTER_CONTAINER" \
        wget -T 5 -q -O /dev/null \
        "http://127.0.0.1:${PORT}/health/ready"; then

        echo "FAILED: $SERVICE post-switch health check failed."
        rollback_route
        exit 1
    fi
fi

echo
echo "========== SERVICE DEPLOYMENT SUCCESSFUL =========="
echo "Service:           $SERVICE"
echo "Previous slot:     $ACTIVE_SLOT"
echo "New active slot:   $INACTIVE_SLOT"
echo "Docker image tag:  $IMAGE_TAG"
echo "Traffic switched successfully."
echo "Previous slot remains available for rollback."
