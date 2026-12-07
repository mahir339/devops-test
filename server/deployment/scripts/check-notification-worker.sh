#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 3 ]]; then
    echo "Usage: $0 <blue|green|local> <rabbitmq-container> <worker-container>"
    exit 2
fi

SLOT="$1"
RABBITMQ_CONTAINER="$2"
WORKER_CONTAINER="$3"

if [[ ! "$SLOT" =~ ^[a-zA-Z0-9_-]+$ ]]; then
    echo "FAILED: Invalid deployment slot."
    exit 2
fi

echo "Checking notification worker slot: $SLOT"

WORKER_STATE=$(docker inspect \
    --format '{{.State.Running}}' "$WORKER_CONTAINER")

if [[ "$WORKER_STATE" != "true" ]]; then
    echo "FAILED: Worker container is not running."
    exit 1
fi

WORKER_ENV=$(docker inspect \
    --format '{{range .Config.Env}}{{println .}}{{end}}' "$WORKER_CONTAINER")

WORKER_SLOT=$(printf '%s\n' "$WORKER_ENV" |
    sed -n 's/^DEPLOYMENT_SLOT=//p' | head -n 1)

if [[ "$WORKER_SLOT" != "$SLOT" ]]; then
    echo "FAILED: Worker container slot does not match $SLOT."
    exit 1
fi

WORKER_HOSTNAME=$(docker exec "$WORKER_CONTAINER" hostname | tr -d '\r\n')

if [[ -z "$WORKER_HOSTNAME" ]]; then
    echo "FAILED: Cannot determine worker hostname."
    exit 1
fi

EXPECTED_PLACED="${SLOT}-${WORKER_HOSTNAME}-notifications.order-placed"
EXPECTED_CANCELLED="${SLOT}-${WORKER_HOSTNAME}-notifications.order-cancelled"

CONSUMERS=$(docker exec "$RABBITMQ_CONTAINER" \
    rabbitmqctl -q list_consumers -p / queue_name consumer_tag active)

if ! awk \
    -v placed="$EXPECTED_PLACED" \
    -v cancelled="$EXPECTED_CANCELLED" '
    $1 == "notifications.order-placed" &&
    $2 == placed && $3 == "true" { p=1 }

    $1 == "notifications.order-cancelled" &&
    $2 == cancelled && $3 == "true" { c=1 }

    END { exit !(p && c) }
    ' <<< "$CONSUMERS"; then

    echo "FAILED: Both active consumers were not found for slot $SLOT."
    echo "RabbitMQ consumer registrations:"
    printf '%s\n' "$CONSUMERS"
    exit 1
fi

echo "HEALTHY: Order-placed consumer is active."
echo "HEALTHY: Order-cancelled consumer is active."
echo "SUCCESS: Notification worker slot $SLOT is ready."
