# Build stage
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY building-blocks/artifacts/packages/ ./building-blocks/artifacts/packages/
COPY catalog-service/ ./catalog-service/

WORKDIR /src/catalog-service
RUN dotnet restore src/Catalog.Api/Catalog.Api.csproj

RUN dotnet publish src/Catalog.Api/Catalog.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore

# Runtime stage (Alpine)
FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine AS runtime

RUN apk upgrade --no-cache \
    && apk add --no-cache krb5-libs \
    && addgroup -g 10001 appgroup \
    && adduser -u 10001 -G appgroup -s /sbin/nologin -D appuser

WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production
ENV ASPNETCORE_HTTP_PORTS=10001
ENV DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=false

RUN apk add --no-cache icu-libs

COPY --from=build --chown=10001:10001 /app/publish .

EXPOSE 10001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD dotnet /app/Catalog.Api.dll --help >/dev/null 2>&1 || exit 1

USER 10001:10001
ENTRYPOINT ["dotnet", "Catalog.Api.dll"]
