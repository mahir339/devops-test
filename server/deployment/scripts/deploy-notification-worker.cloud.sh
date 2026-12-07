#!/usr/bin/env bash
set -Eeuo pipefail

# Serialize backend deployments because services share routing configuration.
exec 8>/tmp/devops-store-backend-deployment.lock
if ! flock -w 900 8; then
    echo "ERROR: Another backend deployment is still running."
    exit 1
fi

# Usage:
# ./deploy-notification-worker.sh <image-tag>

if [[ $# -ne 1 ]]; then
    echo "Usage: $0 <image-tag>"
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

ENV_FILE="${ENV_FILE_PATH:-/home/azureuser/devops-store/.env}"
COMPOSE_FILE="$SERVER_DIR/deployment/compose/backend-slot.cloud.compose.yml"
HEALTH_SCRIPT="$SCRIPT_DIR/check-notification-worker.sh"

WORKER_SERVICE="notification-worker"
RABBITMQ_CONTAINER="devops-store-rabbitmq"

BLUE_WORKER="devops-store-blue-notification-worker"
GREEN_WORKER="devops-store-green-notification-worker"

LOCK_FILE="/tmp/devops-store-notification-worker-deploy.lock"

echo "========== NOTIFICATION WORKER BLUE-GREEN DEPLOYMENT =========="
echo "Image tag: $IMAGE_TAG"

# Serialize worker deployments.
exec 9>"$LOCK_FILE"

if ! flock -n 9; then
    echo "FAILED: Another notification worker deployment is running."
    exit 1
fi

# Load deployment environment.
if [[ ! -r "$ENV_FILE" ]]; then
    echo "FAILED: Root .env file is missing or unreadable: $ENV_FILE"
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

# Confirm shared infrastructure is running.
for container in devops-store-postgres "$RABBITMQ_CONTAINER"; do
    state="$(docker inspect --format '{{.State.Running}}' \
        "$container" 2>/dev/null || true)"

    if [[ "$state" != "true" ]]; then
        echo "FAILED: Required infrastructure is not running: $container"
        exit 1
    fi
done

docker network inspect devops-store-network >/dev/null

# Find the single currently healthy worker.
HEALTHY_SLOTS=()

for slot in blue green; do
    if [[ "$slot" == "blue" ]]; then
        worker="$BLUE_WORKER"
    else
        worker="$GREEN_WORKER"
    fi

    if bash "$HEALTH_SCRIPT" \
        "$slot" "$RABBITMQ_CONTAINER" "$worker" >/dev/null 2>&1; then
        HEALTHY_SLOTS+=("$slot")
    fi
done

if [[ ${#HEALTHY_SLOTS[@]} -eq 0 ]]; then
    echo "FAILED: No healthy Blue/Green worker found."
    echo "No deployment changes have been made."
    exit 1
elif [[ ${#HEALTHY_SLOTS[@]} -eq 1 ]]; then
    OLD_SLOT="${HEALTHY_SLOTS[0]}"
else
    echo "WARNING: Both Blue and Green workers are healthy."
    echo "Selecting the newest successful CI build as active."

    get_worker_build_id() {
        local worker="$1"
        local build_uri

        build_uri="$(docker inspect --format             '{{index .Config.Labels "com.azure.dev.image.build.builduri"}}'             "$worker")"

        if [[ "$build_uri" =~ /Build/([0-9]+)$ ]]; then
            printf '%s' "${BASH_REMATCH[1]}"
        else
            return 1
        fi
    }

    BLUE_BUILD="$(get_worker_build_id "$BLUE_WORKER")" || {
        echo "FAILED: Cannot determine Blue worker build ID."
        exit 1
    }

    GREEN_BUILD="$(get_worker_build_id "$GREEN_WORKER")" || {
        echo "FAILED: Cannot determine Green worker build ID."
        exit 1
    }

    echo "Blue build:  $BLUE_BUILD"
    echo "Green build: $GREEN_BUILD"

    if (( BLUE_BUILD > GREEN_BUILD )); then
        OLD_SLOT="blue"
    elif (( GREEN_BUILD > BLUE_BUILD )); then
        OLD_SLOT="green"
    else
        echo "FAILED: Both workers have the same build ID."
        echo "Manual investigation is required."
        exit 1
    fi
fi

if [[ "$OLD_SLOT" == "blue" ]]; then
    TARGET_SLOT="green"
    OLD_WORKER="$BLUE_WORKER"
    TARGET_WORKER="$GREEN_WORKER"
else
    TARGET_SLOT="blue"
    OLD_WORKER="$GREEN_WORKER"
    TARGET_WORKER="$BLUE_WORKER"
fi

echo "Current active worker: $OLD_SLOT"
echo "Deployment target:     $TARGET_SLOT"

# Prepare the environment required by the complete Compose file.
escape_connection_password() {
    local value="$1"
    value="${value//\'/\'\'}"
    printf "%s" "$value"
}

DB_PASSWORD="$(escape_connection_password "$POSTGRES_PASSWORD")"

export REGISTRY="mahir339"
export IMAGE_TAG
export DEPLOYMENT_SLOT="$TARGET_SLOT"

if [[ "$TARGET_SLOT" == "blue" ]]; then
    export GATEWAY_HOST_PORT="5100"
else
    export GATEWAY_HOST_PORT="5200"
fi

export STORE_ORIGIN="http://store.dits.local"
export ADMIN_ORIGIN="http://admin.dits.local"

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

COMPOSE_PROJECT="devops-store-${TARGET_SLOT}"

compose() {
    docker compose \
        --project-name "$COMPOSE_PROJECT" \
        -f "$COMPOSE_FILE" \
        "$@"
}

# Wait until both RabbitMQ consumers are registered and active.
wait_for_worker() {
    local attempt

    for attempt in $(seq 1 30); do
        if bash "$HEALTH_SCRIPT" \
            "$TARGET_SLOT" "$RABBITMQ_CONTAINER" "$TARGET_WORKER"; then
            return 0
        fi

        echo "Waiting for target worker consumers ($attempt/30)..."
        sleep 2
    done

    echo "FAILED: Target worker did not become healthy."
    return 1
}

TARGET_STARTED=0
OLD_STOPPED=0
DEPLOYMENT_SUCCESS=0

rollback_worker() {
    local original_status=$?

    trap - EXIT
    set +e

    if [[ "$DEPLOYMENT_SUCCESS" == "1" ]]; then
        exit "$original_status"
    fi

    echo
    echo "========== WORKER DEPLOYMENT ROLLBACK =========="

    if [[ "$TARGET_STARTED" == "1" ]]; then
        echo "Stopping unsuccessful target worker..."
        docker stop --time 45 "$TARGET_WORKER" >/dev/null 2>&1
    fi

    if [[ "$OLD_STOPPED" == "1" ]]; then
        echo "Restarting previous worker..."
        docker start "$OLD_WORKER" >/dev/null 2>&1

        if bash "$HEALTH_SCRIPT" \
            "$OLD_SLOT" "$RABBITMQ_CONTAINER" "$OLD_WORKER"; then
            echo "SUCCESS: Previous worker recovered."
        else
            echo "CRITICAL: Previous worker could not be verified."
        fi
    fi

    exit "$original_status"
}

trap rollback_worker EXIT

echo
echo "========== VALIDATING COMPOSE CONFIGURATION =========="

compose config -q

echo "SUCCESS: Compose configuration is valid."

echo
echo "========== PULLING WORKER IMAGE =========="

compose pull "$WORKER_SERVICE"

echo
echo "========== STARTING TARGET WORKER =========="

TARGET_STARTED=1

compose up -d \
    --no-deps \
    --no-build \
    --force-recreate \
    "$WORKER_SERVICE"

echo
echo "========== VERIFYING TARGET WORKER =========="

wait_for_worker

echo
echo "========== STOPPING PREVIOUS WORKER =========="

# Set the rollback flag before stopping so rollback also handles
# an unexpected Docker CLI error after the container has stopped.
OLD_STOPPED=1

docker stop --time 45 "$OLD_WORKER"

echo
echo "========== FINAL TARGET WORKER VERIFICATION =========="

wait_for_worker

DEPLOYMENT_SUCCESS=1

echo
echo "========== DEPLOYMENT SUCCESSFUL =========="
echo "Previous slot: $OLD_SLOT (stopped)"
echo "Active slot:   $TARGET_SLOT"
echo "Image tag:     $IMAGE_TAG"
echo "Grace period:  45 seconds"
echo "Rollback:      Previous container retained."
