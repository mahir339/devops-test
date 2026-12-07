#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 3 ]]; then
    echo "Usage: $0 <blue|green> <gateway-host-port> <rabbitmq-container>"
    exit 2
fi

SLOT="$1"
GATEWAY_PORT="$2"
RABBITMQ_CONTAINER="$3"

if [[ ! "$SLOT" =~ ^(blue|green)$ ]]; then
    echo "FAILED: Slot must be blue or green."
    exit 2
fi

if [[ ! "$GATEWAY_PORT" =~ ^[0-9]+$ ]]; then
    echo "FAILED: Invalid Gateway host port."
    exit 2
fi

command -v curl >/dev/null || {
    echo "FAILED: curl is required."
    exit 2
}

GATEWAY_CONTAINER="devops-store-${SLOT}-gateway"
WORKER_CONTAINER="devops-store-${SLOT}-notification-worker"

echo "Checking backend deployment slot: $SLOT"

GATEWAY_STATE=$(docker inspect --format '{{.State.Running}}' "$GATEWAY_CONTAINER")

if [[ "$GATEWAY_STATE" != "true" ]]; then
    echo "FAILED: Gateway container is not running."
    exit 1
fi

GATEWAY_ENV=$(docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$GATEWAY_CONTAINER")
GATEWAY_SLOT=$(printf '%s\n' "$GATEWAY_ENV" |
    sed -n 's/^DEPLOYMENT_SLOT=//p' | head -n 1)

if [[ "$GATEWAY_SLOT" != "$SLOT" ]]; then
    echo "FAILED: Gateway slot mismatch."
    exit 1
fi

BASE_URL="http://127.0.0.1:${GATEWAY_PORT}"

declare -A ENDPOINTS=(
    [identity]="/status/identity/health/ready"
    [catalog]="/status/catalog/health/ready"
    [customer]="/status/customer/health/ready"
    [inventory]="/status/inventory/health/ready"
    [order]="/status/order/health/ready"
    [notification]="/status/notification/health/ready"
)

for service in identity catalog customer inventory order notification; do
    path="${ENDPOINTS[$service]}"
    healthy=false

    for attempt in $(seq 1 30); do
        if curl --silent --show-error --fail \
            --max-time 5 \
            "${BASE_URL}${path}" >/dev/null 2>&1; then
            healthy=true
            break
        fi
        sleep 2
    done

    if [[ "$healthy" != "true" ]]; then
        echo "FAILED: ${service} readiness check failed."
        exit 1
    fi

    echo "HEALTHY: ${service} API is ready."
done

bash "$(dirname "$0")/check-notification-worker.sh" \
    "$SLOT" "$RABBITMQ_CONTAINER" "$WORKER_CONTAINER"

echo "SUCCESS: Backend slot $SLOT passed all health checks."
