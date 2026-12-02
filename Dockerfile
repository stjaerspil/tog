# Kopieret fra age-of-stjaer @ 5732eca
# 1. Klienten: TypeScript, Vite og Phaser.
FROM node:22-alpine AS client
WORKDIR /client
COPY client/package*.json ./
RUN npm ci --ignore-scripts
COPY client/ ./
RUN npm run build

# 2. Værten: .NET 10 minimal API, der leverer klienten.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY global.json Directory.Build.props ./
COPY src/Tog.Web/ ./Tog.Web/
RUN dotnet publish Tog.Web -c Release -o /app
COPY --from=client /client/dist /app/wwwroot

# 3. Kørsel.
FROM mcr.microsoft.com/dotnet/aspnet:10.0
# wget til sundhedstjekket (Dockers og Coolifys, som prøver curl og så wget) er BusyBox, en statisk fil, der kopieres
# fra BusyBox' eget billede, så byggeriet ikke afhænger af Ubuntus pakkearkiv (det kunne ikke nås fra GitHub 1/12-2026).
COPY --from=busybox:1.37.0-musl /bin/busybox /usr/local/bin/wget
WORKDIR /app
COPY --from=build /app .
USER app
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["dotnet", "Tog.Web.dll"]
