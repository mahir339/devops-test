FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:10.0.404@sha256:cf3f65c82e25016f002204a1940137934f5a368b4fa7084b6b744b08a4832eff AS build
WORKDIR /src

COPY building-blocks/artifacts/packages/ ./building-blocks/artifacts/packages/
COPY notification-service/ ./notification-service/

WORKDIR /src/notification-service
RUN dotnet restore src/Notifications.Worker/Notifications.Worker.csproj \
    && dotnet publish src/Notifications.Worker/Notifications.Worker.csproj \
    -c Release \
    -o /app/publish \
    --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0.15-alpine3.24@sha256:21c3f9798416cba4c0576a947c286231cb71ea2884896cb968253f5c9668f930 AS runtime

RUN apk upgrade --no-cache \
    && apk add --no-cache krb5-libs~=1.22 icu-libs~=78 \
    && addgroup -g 10001 appgroup \
    && adduser -u 10001 -G appgroup -s /sbin/nologin -D appuser

WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production
ENV ASPNETCORE_HTTP_PORTS=10006
ENV DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=false

COPY --from=build --chown=10001:10001 /app/publish .

EXPOSE 10006

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["/bin/sh", "-c", "dotnet /app/Notifications.Worker.dll --help >/dev/null 2>&1 || exit 1"]

USER 10001:10001
ENTRYPOINT ["dotnet", "Notifications.Worker.dll"]
