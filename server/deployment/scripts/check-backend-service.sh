#!/usr/bin/env bash
set -Eeuo pipefail

# Usage:
# ./check-backend-service.sh <service> <blue|green>
#
# Supported services:
# identity catalog customer inventory order notification
# notification-worker gateway

if [[ $# -ne 2 ]]; then
    echo "Usage: $0 <service> <blue|green>"
    exit 2
fi

SERVICE="$1"
SLOT="$2"

if [[ ! "$SLOT" =~ ^(blue|green)$ ]]; then
    echo "FAILED: Slot must be blue or green."
    exit 2
fi

case "$SERVICE" in
    identity)             PORT=5006 ;;
    catalog)              PORT=5001 ;;
    customer)             PORT=5002 ;;
    inventory)            PORT=5003 ;;
    order)                PORT=5004 ;;
    notification)         PORT=5005 ;;
    gateway)              PORT=5000 ;;
    notification-worker)  PORT="" ;;
    *)
        echo "FAILED: Unsupported backend service: $SERVICE"
        exit 2
        ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

CONTAINER="devops-store-${SLOT}-${SERVICE}"
ROUTER_CONTAINER="devops-store-service-router"
RABBITMQ_CONTAINER="devops-store-rabbitmq"

echo "========== TARGETED BACKEND HEALTH CHECK =========="
echo "Service:   $SERVICE"
echo "Slot:      $SLOT"
echo "Container: $CONTAINER"

# 1. Confirm the target container exists.
if ! docker inspect "$CONTAINER" >/dev/null 2>&1; then
    echo "FAILED: Target container does not exist."
    exit 1
fi

# 2. Confirm the container is running.
CONTAINER_STATE="$(docker inspect --format '{{.State.Running}}' "$CONTAINER")"

if [[ "$CONTAINER_STATE" != "true" ]]; then
    echo "FAILED: Target container is not running."
    exit 1
fi

# 3. Confirm the container belongs to the requested slot.
CONTAINER_ENV="$(docker inspect \
    --format '{{range .Config.Env}}{{println .}}{{end}}' "$CONTAINER")"

CONTAINER_SLOT="$(printf '%s\n' "$CONTAINER_ENV" |
    sed -n 's/^DEPLOYMENT_SLOT=//p' | head -n 1)"

if [[ "$CONTAINER_SLOT" != "$SLOT" ]]; then
    echo "FAILED: Container slot mismatch."
    echo "Expected: $SLOT"
    echo "Actual:   ${CONTAINER_SLOT:-missing}"
    exit 1
fi

echo "SUCCESS: Container is running in the correct slot."

# 4. Notification Worker uses RabbitMQ consumer validation.
if [[ "$SERVICE" == "notification-worker" ]]; then
    bash "$SCRIPT_DIR/check-notification-worker.sh" \
        "$SLOT" \
        "$RABBITMQ_CONTAINER" \
        "$CONTAINER"

    echo "SUCCESS: Notification Worker passed readiness checks."
    exit 0
fi

# 5. Check HTTP services directly, without using active routing.
if ! docker inspect "$ROUTER_CONTAINER" >/dev/null 2>&1; then
    echo "FAILED: Internal service router does not exist."
    exit 1
fi

ROUTER_STATE="$(docker inspect \
    --format '{{.State.Running}}' "$ROUTER_CONTAINER")"

if [[ "$ROUTER_STATE" != "true" ]]; then
    echo "FAILED: Internal service router is not running."
    exit 1
fi

if [[ "$SERVICE" == "gateway" ]]; then
    HEALTH_URL="http://${CONTAINER}:5000/health/ready"
else
    HEALTH_URL="http://${CONTAINER}:${PORT}/health/ready"
fi

echo "Readiness URL: $HEALTH_URL"
echo "Checking readiness (maximum 30 attempts)..."

HEALTHY=false

for attempt in $(seq 1 30); do
    if docker exec "$ROUTER_CONTAINER" \
        wget -T 5 -q -O /dev/null "$HEALTH_URL" 2>/dev/null; then

        HEALTHY=true
        echo "SUCCESS: $SERVICE readiness check passed."
        break
    fi

    echo "Attempt $attempt/30: Service not ready yet."
    sleep 2
done

if [[ "$HEALTHY" != "true" ]]; then
    echo "FAILED: $SERVICE did not become healthy."
    exit 1
fi

echo "SUCCESS: $SERVICE in $SLOT slot passed all targeted checks."
