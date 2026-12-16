# Stage 1: Development
# Zweck: Dev-Container mit Hot-Run (bootRun). Build-Kontext ist das Repository-
# Wurzelverzeichnis; der Quellcode kommt per Volume (../backend:/app).
FROM gradle:9-jdk21 AS development
# Build-Args für lokalen Nutzer (Standard: 1000:1000)
ARG UID=1000
ARG GID=1000

# Arbeitsverzeichnis setzen
WORKDIR /app
USER ${UID}:${GID}

# Dev-Port freigeben
EXPOSE 8081
CMD ["./gradlew", "--no-daemon", "bootRun"]


# Stage 2a: Frontend-Build
# Zweck: Angular-Produktions-Build, der in das Backend-Jar eingebettet wird.
# Der Build-Kontext ist das Repository-Wurzelverzeichnis (siehe docker/*.yml).
FROM node:22-alpine AS frontend-build
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build


# Stage 2a-2: Optionales React-Frontend (frontend-v2) unter /v2/.
# Fehlt frontend-v2/package.json im Build-Kontext, bleibt das Ergebnis leer und
# es wird nur Angular ausgeliefert.
FROM node:22-alpine AS frontend-v2-build
WORKDIR /frontend-v2
COPY frontend-v2/ ./
RUN mkdir -p /out && if [ -f package.json ]; then npm ci && npm run build && cp -r dist/. /out/; fi


# Stage 2b: Backend-Build
# Zweck: Artifact-Build für das Prod-Image. Gradle übernimmt das gebaute
# Frontend aus ../frontend/dist/openfls/browser in die Static Resources.
FROM gradle:9-jdk21 AS build
# Build-Args für lokalen Nutzer (Standard: 1000:1000)
ARG UID=1000
ARG GID=1000
# Nutzer/Gruppe im Image anlegen, falls nicht vorhanden
RUN set -e; \
    if ! getent group "${GID}" >/dev/null 2>&1; then \
      groupadd -g "${GID}" app; \
    fi; \
    if ! getent passwd "${UID}" >/dev/null 2>&1; then \
      useradd -m -u "${UID}" -g "${GID}" app; \
    fi
# Arbeitsverzeichnis setzen und Quellcode kopieren (mit korrektem Owner)
WORKDIR /workspace
RUN mkdir -p /workspace && chown ${UID}:${GID} /workspace
COPY --chown=${UID}:${GID} backend/ /workspace/backend/
# Der Test-Task liest den Logging Guide (docs/logging-guide.md) als Input.
COPY --chown=${UID}:${GID} docs/logging-guide.md /workspace/docs/logging-guide.md
COPY --chown=${UID}:${GID} --from=frontend-build /frontend/dist /workspace/frontend/dist
COPY --chown=${UID}:${GID} --from=frontend-v2-build /out /workspace/frontend-v2/dist
WORKDIR /workspace/backend
USER ${UID}:${GID}
# Wegwerf-Schlüssel nur für die Tests (Test-Klassenpfad, landen nicht im Jar).
# Die echten JWT-Keys werden zur Laufzeit via Compose-Secrets injiziert.
RUN openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out src/test/resources/private.key \
 && openssl pkey -in src/test/resources/private.key -pubout -out src/test/resources/public.key
# Jar bauen
RUN ./gradlew --no-daemon clean build

# Stage 3: Prod
# Zweck: Schlankes Runtime-Image mit JRE (Backend inkl. eingebettetem Frontend)
FROM eclipse-temurin:21-jre AS prod
# Build-Args für lokalen Nutzer (Standard: 1000:1000)
ARG UID=1000
ARG GID=1000
# Arbeitsverzeichnis setzen und Jar aus Build-Stage kopieren
WORKDIR /app
COPY --from=build /workspace/backend/build/libs/*.jar app.jar
# Log-Verzeichnisse vorbereiten (Owner per numerischer UID/GID)
RUN mkdir -p /logs /app/logs \
    && chown -R "${UID}:${GID}" /logs /app/logs
# Standard-Umgebungsvariablen für Runtime
ENV SESSION_TIMEOUT=36000 \
    MYSQL_DATABASE=openfls \
    MYSQL_HOST=localhost
EXPOSE 8081
# Anwendung nicht als root starten (numerische UID/GID vermeiden passwd-Abhängigkeit)
USER ${UID}:${GID}
CMD ["java", "-jar", "app.jar"]
