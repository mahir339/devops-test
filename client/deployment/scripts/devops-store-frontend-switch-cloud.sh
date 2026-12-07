#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "$#" -ne 2 ]]; then
    echo "Usage: devops-store-frontend-switch-cloud <store-port> <admin-port>"
    exit 2
fi

STORE_PORT="$1"
ADMIN_PORT="$2"

case "${STORE_PORT}:${ADMIN_PORT}" in
    8181:8182|8281:8282) ;;
    *)
        echo "ERROR: Unsupported frontend slot ports."
        exit 2
        ;;
esac

UPSTREAM_FILE="/etc/nginx/conf.d/devops-store-cloud-upstreams.conf"

if [[ ! -f "$UPSTREAM_FILE" ]]; then
    echo "ERROR: Cloud Nginx upstream configuration not found."
    exit 1
fi

TEMP_CONFIG="$(mktemp /etc/nginx/conf.d/.cloud-upstreams.XXXXXX)"
BACKUP_CONFIG="$(mktemp /etc/nginx/conf.d/.cloud-backup.XXXXXX)"

cleanup() {
    rm -f "$TEMP_CONFIG" "$BACKUP_CONFIG"
}
trap cleanup EXIT

cp -a "$UPSTREAM_FILE" "$BACKUP_CONFIG"

cat > "$TEMP_CONFIG" <<CONFIG_EOF
upstream store_frontend {
    server 127.0.0.1:${STORE_PORT};
}

upstream admin_frontend {
    server 127.0.0.1:${ADMIN_PORT};
}
CONFIG_EOF

install -m 0644 "$TEMP_CONFIG" "$UPSTREAM_FILE"

if ! nginx -t; then
    echo "ERROR: Nginx validation failed. Restoring previous configuration."
    install -m 0644 "$BACKUP_CONFIG" "$UPSTREAM_FILE"
    exit 1
fi

if ! systemctl reload nginx; then
    echo "ERROR: Nginx reload failed. Restoring previous configuration."
    install -m 0644 "$BACKUP_CONFIG" "$UPSTREAM_FILE"
    nginx -t
    systemctl reload nginx
    exit 1
fi

echo "NGINX_CLOUD_SWITCH_SUCCESS"
echo "Store port: $STORE_PORT"
echo "Admin port: $ADMIN_PORT"
