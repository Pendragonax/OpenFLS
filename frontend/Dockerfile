# Stage 1: Development
# Zweck: Dev-Container (ng serve mit Hot Reload). Das Produktions-Frontend wird
# nicht mehr als eigenes Image gebaut, sondern im Backend-Image ausgeliefert
# (siehe backend/Dockerfile).
# node:22-alpine (statt 22.12), damit devDeps wie jsdom (>=22.13) die
# Engine-Anforderung erfüllen.
FROM node:22-alpine AS development
# Build-Args für lokalen Nutzer (Standard: 1000:1000)
ARG UID=1000
ARG GID=1000

# Entwicklungsmodus setzen
ENV NODE_ENV=development

# Arbeitsverzeichnis setzen und Abhängigkeiten installieren
WORKDIR /app
RUN npm install -g @angular/cli@21.1.0
USER ${UID}:${GID}

# Dev-Ports freigeben
EXPOSE 4200 49153
ENTRYPOINT ["sh", "entrypoint.sh"]
