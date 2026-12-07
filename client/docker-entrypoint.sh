#!/bin/sh
set -eu

: "${API_BASE_URL:?API_BASE_URL is required}"
: "${APP_ENVIRONMENT:?APP_ENVIRONMENT is required}"

case "$API_BASE_URL" in
  http://*|https://*) ;;
  *)
    echo "Invalid API_BASE_URL: must start with http:// or https://"
    exit 1
    ;;
esac

case "$APP_ENVIRONMENT" in
  development|staging|production) ;;
  *)
    echo "Invalid APP_ENVIRONMENT"
    exit 1
    ;;
esac

printf '{"apiBaseUrl":"%s","environment":"%s"}\n' \
  "${API_BASE_URL%/}" "$APP_ENVIRONMENT" \
  > /usr/share/nginx/html/config.json

exec "$@"
