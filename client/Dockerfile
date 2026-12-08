# Build stage
FROM --platform=$BUILDPLATFORM node:22.23.5-alpine3.25@sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694 AS build
WORKDIR /app

COPY client/package*.json ./
RUN npm ci

COPY client/ ./
RUN npm run build

# Runtime stage (Alpine Nginx)
FROM nginx:1.31.10-alpine3.24@sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae AS runtime

RUN apk upgrade --no-cache

RUN sed -i 's/listen  *[0-9]*/listen 8080/g' /etc/nginx/conf.d/default.conf \
    && sed -i '/user  nginx;/d' /etc/nginx/nginx.conf \
    && chown -R 101:101 /var/cache/nginx \
    && chown -R 101:101 /var/log/nginx \
    && chown -R 101:101 /etc/nginx/conf.d \
    && touch /var/run/nginx.pid \
    && chown -R 101:101 /var/run/nginx.pid

COPY --from=build --chown=101:101 /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["/bin/sh", "-c", "wget -qO- http://127.0.0.1:8080/ >/dev/null 2>&1 || exit 1"]

USER 101:101
ENTRYPOINT ["nginx", "-g", "daemon off;"]
