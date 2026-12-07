#!/usr/bin/env bash
set -Eeuo pipefail

IMAGE_TAG="${1:?Usage: deploy-frontend-slot.sh <frontend-ci-build-id>}"

REGISTRY="${REGISTRY:-mahir339}"
: "${API_BASE_URL:?API_BASE_URL must be supplied by DevOps-Store-Cloud-Config}"
APP_ENVIRONMENT="${APP_ENVIRONMENT:-production}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="$SCRIPT_DIR/../compose/frontend-slots.cloud.compose.yml"
UPSTREAM_FILE="/etc/nginx/conf.d/devops-store-cloud-upstreams.conf"
SWITCH_HELPER="/usr/local/sbin/devops-store-frontend-switch-cloud"

if [[ ! "$IMAGE_TAG" =~ ^[0-9]+$ ]]; then
    echo "ERROR: Invalid frontend CI Build ID."
    exit 1
fi

if [[ ! -f "$COMPOSE_FILE" || ! -f "$UPSTREAM_FILE" ]]; then
    echo "ERROR: Compose file or Nginx upstream file is missing."
    exit 1
fi

if [[ ! -x "$SWITCH_HELPER" ]]; then
    echo "ERROR: Nginx switch helper is missing."
    exit 1
fi

echo "===== DETECTING ACTIVE FRONTEND SLOT ====="

CURRENT_STORE_PORT="$(
    awk '
        $1 == "server" {
            split($2, parts, ":")
            gsub(/;/, "", parts[2])
            print parts[2]
            exit
        }
    ' "$UPSTREAM_FILE"
)"

case "$CURRENT_STORE_PORT" in
    8181)
        DEPLOYMENT_SLOT="green"
        STORE_HOST_PORT=8281
        ADMIN_HOST_PORT=8282
        ;;
    8281)
        DEPLOYMENT_SLOT="blue"
        STORE_HOST_PORT=8181
        ADMIN_HOST_PORT=8182
        ;;
    8081)
        DEPLOYMENT_SLOT="blue"
        STORE_HOST_PORT=8181
        ADMIN_HOST_PORT=8182
        ;;
    *)
        echo "ERROR: Unknown active Store port: $CURRENT_STORE_PORT"
        exit 1
        ;;
esac

echo "Current Store port: $CURRENT_STORE_PORT"
echo "Target slot: $DEPLOYMENT_SLOT"
echo "Frontend CI Build ID: $IMAGE_TAG"

export REGISTRY IMAGE_TAG DEPLOYMENT_SLOT
export STORE_HOST_PORT ADMIN_HOST_PORT
export API_BASE_URL APP_ENVIRONMENT

echo
echo "===== CHECKING DOCKER NETWORK ====="
docker network inspect devops-store-network >/dev/null

echo
echo "===== PULLING VERSIONED FRONTEND IMAGES ====="
docker pull "${REGISTRY}/devops-test-store-store:${IMAGE_TAG}"
docker pull "${REGISTRY}/devops-test-store-admin:${IMAGE_TAG}"

echo
echo "===== DEPLOYING INACTIVE SLOT ====="

# Separate Compose project names keep Blue and Green independent.
docker compose -p "devops-store-frontend-${DEPLOYMENT_SLOT}" \
    -f "$COMPOSE_FILE" up -d --force-recreate

check_health() {
    local url="$1"
    local name="$2"

    echo "Checking $name: $url"

    for attempt in $(seq 1 30); do
        if curl --fail --silent "$url" >/dev/null 2>&1; then
            echo "$name health check passed."
            return 0
        fi
        sleep 2
    done

    echo "ERROR: $name health check failed."
    return 1
}

echo
echo "===== HEALTH CHECKS ====="
check_health "http://127.0.0.1:${STORE_HOST_PORT}/" "Store"
check_health "http://127.0.0.1:${ADMIN_HOST_PORT}/" "Admin"

check_runtime_config() {
    local url="$1"
    local name="$2"
    local config

    config="$(curl --fail --silent "$url/config.json")" || {
        echo "ERROR: $name config.json unavailable."
        return 1
    }

    if [[ "$config" != *'"apiBaseUrl"'* ||
          "$config" != *'"environment"'* ]]; then
        echo "ERROR: $name runtime configuration invalid."
        return 1
    fi

    echo "$name runtime configuration passed."
}

check_runtime_config "http://127.0.0.1:${STORE_HOST_PORT}" "Store"
check_runtime_config "http://127.0.0.1:${ADMIN_HOST_PORT}" "Admin"

echo
echo "===== SWITCHING NGINX TRAFFIC ====="

sudo -n "$SWITCH_HELPER" "$STORE_HOST_PORT" "$ADMIN_HOST_PORT"

echo
echo "===== VERIFYING ACTIVE FRONTEND ROUTING ====="

check_health "http://127.0.0.1:${STORE_HOST_PORT}/" "New Store slot"
check_health "http://127.0.0.1:${ADMIN_HOST_PORT}/" "New Admin slot"

echo


echo "===== FRONTEND BLUE-GREEN DEPLOYMENT SUCCESSFUL ====="
echo "Active slot: $DEPLOYMENT_SLOT"
echo "Store: http://store.dits.local"
echo "Admin: http://admin.dits.local"
echo "API: http://api.dits.local"
echo "Previous slot retained for rollback."
